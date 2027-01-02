//! Les fenêtres et les frappes de Windows, pour prendre une sélection et la remplacer.

use std::thread::sleep;
use std::time::Duration;

use aria_coeur::fenetre::installation::est_eleve;
use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DwmGetWindowAttribute};
use windows::Win32::Security::{GetTokenInformation, TOKEN_ELEVATION, TOKEN_QUERY, TokenElevation};
use windows::Win32::System::Threading::{OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBD_EVENT_FLAGS, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY,
    KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC, MapVirtualKeyW, SendInput, VIRTUAL_KEY, VK_C, VK_CONTROL, VK_INSERT,
    VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT, VK_V,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GW_HWNDNEXT, GWL_EXSTYLE, GetClassNameW, GetForegroundWindow, GetTopWindow, GetWindow, GetWindowLongW,
    GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, SW_RESTORE,
    SetForegroundWindow, ShowWindowAsync, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
};

use super::presse_papiers::{self, Contenu};
use super::{Bureau, Cible, Devant, Offre};

/// Les fenêtres de Windows lui-même : rien à y corriger.
const DE_WINDOWS: [&str; 6] = [
    "NotifyIconOverflowWindow",
    "Progman",
    "Shell_SecondaryTrayWnd",
    "Shell_TrayWnd",
    "TopLevelWindowForOverflowXamlIsland",
    "WorkerW",
];
/// Les terminaux : sans sélection, Ctrl+C y arrête la commande en cours. Ctrl+Inser copie aussi, et n'arrête rien.
const TERMINAUX: [&str; 8] = [
    "Alacritty",
    "CASCADIA_HOSTING_WINDOW_CLASS",
    "ConsoleWindowClass",
    "KiTTY",
    "PuTTY",
    "VirtualConsoleClass",
    "mintty",
    "org.wezfurlong.wezterm",
];
/// Un titre plus long est coupé : il se lit sur une ligne.
const TITRE_MAX: usize = 120;
const MODIFICATEURS: [VIRTUAL_KEY; 5] = [VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN];

pub struct Windows;

fn fenetre(cible: &Cible) -> HWND {
    HWND(cible.poignee as *mut core::ffi::c_void)
}

#[allow(unsafe_code)]
fn processus_de(fenetre: HWND) -> u32 {
    let mut processus = 0;
    // SAFETY : `processus` vit pendant l'appel ; une fenêtre disparue le laisse à zéro.
    unsafe { GetWindowThreadProcessId(fenetre, Some(&raw mut processus)) };
    processus
}

fn texte(tampon: &[u16], taille: i32) -> String {
    let lu = tampon.get(..usize::try_from(taille).unwrap_or(0));
    String::from_utf16_lossy(lu.unwrap_or_default())
}

#[allow(unsafe_code)]
fn classe_de(fenetre: HWND) -> String {
    let mut tampon = [0u16; 128];
    // SAFETY : Windows écrit au plus la taille du tampon.
    let taille = unsafe { GetClassNameW(fenetre, &mut tampon) };
    texte(&tampon, taille)
}

#[allow(unsafe_code)]
fn titre_de(fenetre: HWND) -> String {
    let mut tampon = [0u16; 512];
    // SAFETY : Windows écrit au plus la taille du tampon.
    let taille = unsafe { GetWindowTextW(fenetre, &mut tampon) };
    lisible(&texte(&tampon, taille))
}

/// Un titre sur une ligne, sans caractère invisible, coupé s'il est trop long.
fn lisible(titre: &str) -> String {
    let propre: String = titre
        .chars()
        .filter(|c| !c.is_control() && !('\u{200b}'..='\u{202e}').contains(c) && *c != '\u{feff}')
        .collect();
    let propre = propre.trim();
    if propre.chars().count() <= TITRE_MAX {
        return propre.to_owned();
    }
    let debut: String = propre.chars().take(TITRE_MAX - 1).collect();
    format!("{}…", debut.trim_end())
}

/// Une fenêtre où l'on a pu écrire : visible, entière, et ni un outil ni une incrustation, qui restent au-dessus de tout
/// sans avoir jamais eu la main.
#[allow(unsafe_code)]
fn est_un_logiciel(fenetre: HWND) -> bool {
    let a_part = WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0 | WS_EX_TOPMOST.0;
    // SAFETY : des lectures sur une fenêtre ; disparue entre-temps, elle répond zéro, donc « invisible ».
    let (visible, styles) = unsafe {
        (
            IsWindowVisible(fenetre).as_bool() && !IsIconic(fenetre).as_bool(),
            GetWindowLongW(fenetre, GWL_EXSTYLE).cast_unsigned(),
        )
    };
    visible && styles & a_part == 0 && !est_masquee(fenetre)
}

/// Une appli du Store fermée, ou la fenêtre d'un autre bureau virtuel : « visible » pour Windows, mais pas à l'écran.
#[allow(unsafe_code)]
fn est_masquee(fenetre: HWND) -> bool {
    let mut masquee = 0u32;
    let taille = u32::try_from(size_of::<u32>()).unwrap_or(0);
    // SAFETY : `masquee` a la taille annoncée, et vit pendant l'appel.
    let lu = unsafe { DwmGetWindowAttribute(fenetre, DWMWA_CLOAKED, (&raw mut masquee).cast(), taille) };
    lu.is_ok() && masquee != 0
}

fn cible_de(fenetre: HWND, processus: u32, classe: &str) -> Cible {
    Cible {
        poignee: fenetre.0 as isize,
        processus,
        titre: titre_de(fenetre),
        terminal: TERMINAUX.contains(&classe),
    }
}

/// Une poignée de Windows, fermée en partant.
struct Poignee(HANDLE);

impl Drop for Poignee {
    #[allow(unsafe_code)]
    fn drop(&mut self) {
        // SAFETY : ouverte par ce module, et fermée ici seulement.
        let _ = unsafe { CloseHandle(self.0) };
    }
}

/// Ce processus a-t-il les droits administrateur ? `None` si Windows refuse de le dire, ce qu'il fait pour un processus
/// mieux protégé que le nôtre.
#[allow(unsafe_code)]
fn eleve(processus: u32) -> Option<bool> {
    // SAFETY : une poignée neuve, fermée par `Poignee`.
    let ouvert = Poignee(unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, processus) }.ok()?);
    let mut jeton = HANDLE::default();
    // SAFETY : `jeton` vit pendant l'appel ; sa poignée est fermée par `Poignee`.
    unsafe { OpenProcessToken(ouvert.0, TOKEN_QUERY, &raw mut jeton) }.ok()?;
    let jeton = Poignee(jeton);
    let mut elevation = TOKEN_ELEVATION::default();
    let mut taille = u32::try_from(size_of::<TOKEN_ELEVATION>()).ok()?;
    // SAFETY : `elevation` a la taille annoncée, et vit pendant l'appel.
    unsafe {
        GetTokenInformation(
            jeton.0,
            TokenElevation,
            Some((&raw mut elevation).cast()),
            taille,
            &raw mut taille,
        )
    }
    .ok()?;
    Some(elevation.TokenIsElevated != 0)
}

#[allow(unsafe_code)]
fn frappe(touche: VIRTUAL_KEY, relachee: bool) -> INPUT {
    // SAFETY : une conversion de code de touche, sans mémoire en jeu.
    let place = unsafe { MapVirtualKeyW(u32::from(touche.0), MAPVK_VK_TO_VSC) };
    let mut drapeaux = KEYBD_EVENT_FLAGS(0);
    if relachee {
        drapeaux |= KEYEVENTF_KEYUP;
    }
    // Sans lui, Inser est celle du pavé numérique.
    if [VK_INSERT, VK_LWIN, VK_RWIN].contains(&touche) {
        drapeaux |= KEYEVENTF_EXTENDEDKEY;
    }
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: touche,
                wScan: u16::try_from(place).unwrap_or(0),
                dwFlags: drapeaux,
                ..KEYBDINPUT::default()
            },
        },
    }
}

/// Envoie ces frappes à la fenêtre au premier plan, d'un seul tenant.
#[allow(unsafe_code)]
fn envoyer(frappes: &[INPUT]) -> bool {
    let taille = i32::try_from(size_of::<INPUT>()).unwrap_or(0);
    // SAFETY : la tranche et la taille d'un élément sont celles de `INPUT` ; Windows ne fait que lire.
    let envoyees = unsafe { SendInput(frappes, taille) };
    usize::try_from(envoyees).is_ok_and(|n| n == frappes.len())
}

fn avec_ctrl(touche: VIRTUAL_KEY) -> bool {
    envoyer(&[
        frappe(VK_CONTROL, false),
        frappe(touche, false),
        frappe(touche, true),
        frappe(VK_CONTROL, true),
    ])
}

#[allow(unsafe_code)]
fn enfoncee(touche: VIRTUAL_KEY) -> bool {
    // SAFETY : une lecture de l'état d'une touche ; le bit de signe dit qu'elle est enfoncée.
    (unsafe { GetAsyncKeyState(i32::from(touche.0)) }) < 0
}

/// `cible` a-t-elle la main en ce moment ? Les frappes vont à la fenêtre de devant, quelle qu'elle soit : sans cette
/// question juste avant, elles partiraient dans un logiciel ouvert entre-temps.
#[allow(unsafe_code)]
fn est_devant(cible: &Cible) -> bool {
    // SAFETY : fonction sans paramètre.
    unsafe { GetForegroundWindow() == fenetre(cible) }
}

impl Bureau for Windows {
    type Contenu = Contenu;

    #[allow(unsafe_code)]
    fn devant(&self) -> Devant {
        // SAFETY : fonction sans paramètre ; elle peut ne rendre aucune fenêtre.
        let devant = unsafe { GetForegroundWindow() };
        let processus = processus_de(devant);
        if devant.is_invalid() || processus == 0 {
            return Devant::Personne;
        }
        if processus == std::process::id() {
            return Devant::Plume;
        }
        let classe = classe_de(devant);
        if DE_WINDOWS.contains(&classe.as_str()) {
            return Devant::Personne;
        }
        Devant::Autre(cible_de(devant, processus, &classe))
    }

    #[allow(unsafe_code)]
    fn derriere(&self) -> Option<Cible> {
        // SAFETY : sans fenêtre donnée, la plus haute de l'écran.
        let mut suivante = unsafe { GetTopWindow(None) }.ok();
        // De haut en bas ; une fenêtre qui disparaît arrête la suite, et le nombre est borné au cas où elle tournerait.
        for _ in 0..2_000 {
            let fenetre = suivante?;
            let processus = processus_de(fenetre);
            if processus != 0 && processus != std::process::id() && est_un_logiciel(fenetre) {
                let classe = classe_de(fenetre);
                if !DE_WINDOWS.contains(&classe.as_str()) {
                    let cible = cible_de(fenetre, processus, &classe);
                    if !cible.titre.is_empty() {
                        return Some(cible);
                    }
                }
            }
            // SAFETY : une lecture de l'ordre des fenêtres ; la dernière n'a pas de suivante.
            suivante = unsafe { GetWindow(fenetre, GW_HWNDNEXT) }.ok();
        }
        None
    }

    /// Windows redonne le numéro d'une fenêtre fermée : son processus dit si c'est encore elle.
    #[allow(unsafe_code)]
    fn existe(&self, cible: &Cible) -> bool {
        // SAFETY : un numéro périmé est justement ce que cette fonction sait dire.
        unsafe { IsWindow(Some(fenetre(cible))) }.as_bool() && processus_de(fenetre(cible)) == cible.processus
    }

    fn accessible(&self, cible: &Cible) -> bool {
        est_eleve() || eleve(cible.processus) == Some(false)
    }

    #[allow(unsafe_code)]
    fn ramener(&self, cible: &Cible) -> bool {
        let voulue = fenetre(cible);
        // SAFETY : une fenêtre qui vient d'être reconnue ; disparue entre-temps, ces appels échouent sans effet.
        unsafe {
            if IsIconic(voulue).as_bool() {
                let _ = ShowWindowAsync(voulue, SW_RESTORE);
            }
            // Permis : Plume a la main, l'utilisateur vient d'y cliquer.
            let _ = SetForegroundWindow(voulue);
        }
        (0..40).any(|_| {
            sleep(Duration::from_millis(15));
            est_devant(cible)
        })
    }

    fn attendre_les_mains(&self) {
        for _ in 0..60 {
            if !MODIFICATEURS.into_iter().any(enfoncee) {
                return;
            }
            sleep(Duration::from_millis(25));
        }
        // Une touche bloquée : relâchée à sa place.
        let restees: Vec<INPUT> = MODIFICATEURS
            .into_iter()
            .filter(|touche| enfoncee(*touche))
            .map(|touche| frappe(touche, true))
            .collect();
        if !restees.is_empty() {
            envoyer(&restees);
        }
    }

    fn frapper_copier(&self, cible: &Cible) -> bool {
        est_devant(cible) && avec_ctrl(if cible.terminal { VK_INSERT } else { VK_C })
    }

    fn offrir(&self, texte: &str, cible: &Cible) -> Offre {
        presse_papiers::offrir(texte, cible.processus, || est_devant(cible) && avec_ctrl(VK_V))
    }

    fn mettre_de_cote(&self) -> Option<Contenu> {
        presse_papiers::mettre_de_cote()
    }

    fn remettre(&self, contenu: Contenu) -> bool {
        presse_papiers::remettre(&contenu)
    }

    fn numero(&self) -> u32 {
        presse_papiers::numero()
    }

    fn lire(&self) -> Option<String> {
        presse_papiers::lire()
    }

    fn deposer(&self, texte: &str) -> bool {
        presse_papiers::deposer(texte)
    }

    fn attendre(&self, duree: Duration) {
        sleep(duree);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_titre_tient_sur_une_ligne() {
        assert_eq!(
            lisible("  Note\r\n - Bloc\u{200b}-notes\u{202e} "),
            "Note - Bloc-notes"
        );
        let long = lisible(&"é".repeat(400));
        assert_eq!(long.chars().count(), TITRE_MAX);
        assert!(long.ends_with('…'));
        assert_eq!(lisible(""), "");
    }

    #[test]
    fn les_droits_d_un_processus_se_lisent() {
        assert_eq!(eleve(std::process::id()), Some(est_eleve()));
        // Le processus « System » ne se laisse pas ouvrir : il compte comme protégé.
        assert_eq!(eleve(4), None);
    }

    #[test]
    fn une_fenetre_disparue_n_existe_plus() {
        let disparue = Cible {
            poignee: 0x7fff_fff0,
            processus: std::process::id(),
            titre: String::new(),
            terminal: false,
        };
        assert!(!Windows.existe(&disparue));
    }
}
