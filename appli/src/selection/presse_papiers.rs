//! Le presse-papiers de Windows : mis de côté et remis format par format, lu, rempli, et offert à un collage en sachant
//! si quelqu'un l'a lu.
//!
//! Offrir (`offrir`) ne dépose pas le texte d'avance : Windows vient le demander quand un logiciel le lit
//! (`WM_RENDERFORMAT`). Sans cela, il faudrait deviner quand remettre l'ancien contenu, et un logiciel lent collerait
//! celui-là à la place du texte corrigé.
//!
//! Ne se garde pas : un format privé qui n'est pas un bloc de mémoire (les fichiers virtuels d'un message d'Outlook). Ce
//! qui est écrit ici reste hors de l'historique de Windows (Win+V), sauf un texte laissé exprès à l'utilisateur.

use std::cell::RefCell;
use std::thread::sleep;
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{GlobalFree, HANDLE, HGLOBAL, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Graphics::Gdi::{
    DeleteEnhMetaFile, GetEnhMetaFileBits, HENHMETAFILE, SetEnhMetaFileBits,
};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData, GetClipboardFormatNameW,
    GetClipboardOwner, GetClipboardSequenceNumber, GetOpenClipboardWindow, OpenClipboard,
    RegisterClipboardFormatW, SetClipboardData,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Memory::{GMEM_MOVEABLE, GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetWindowThreadProcessId, HWND_MESSAGE,
    MSG, MsgWaitForMultipleObjects, PM_REMOVE, PeekMessageW, QS_ALLINPUT, RegisterClassW, WINDOW_EX_STYLE,
    WINDOW_STYLE, WM_RENDERFORMAT, WNDCLASSW,
};
use windows::core::{PCWSTR, w};

use super::Offre;

const TEXTE: u32 = 13;
const METAFICHIER: u32 = 14;
/// Des dessins que Windows tient hors de la mémoire partagée, et qu'il refait lui-même depuis un format voisin gardé :
/// l'image depuis `CF_DIB`, l'ancien métafichier depuis le nouveau. Puis ce que seul un logiciel sait afficher.
const LAISSES: [u32; 8] = [2, 3, 9, 0x80, 0x81, 0x82, 0x83, 0x8E];
/// Les formats privés, que Windows ne libère pas ou tient comme des dessins.
const PRIVES: std::ops::RangeInclusive<u32> = 0x200..=0x3FF;
/// Ils ne valent que pour le logiciel qui a copié : remis sans lui, ils tromperaient celui qui colle.
const LIES_A_LEUR_LOGICIEL: [&str; 2] = ["DataObject", "Ole Private Data"];
/// Au-delà, remettre le contenu demanderait trop de mémoire : on n'y touche pas.
const OCTETS_MAX: usize = 256 * 1024 * 1024;

/// Un logiciel qui colle lit le texte aussitôt ; un autre programme a pu le lire avant lui (un gestionnaire de
/// presse-papiers). Dans le doute, on attend plus.
const APRES_LA_FRAPPE: Duration = Duration::from_millis(400);
const APRES_UN_INCONNU: Duration = Duration::from_millis(1000);
const APRES_LA_LECTURE: Duration = Duration::from_millis(150);
const SANS_LECTURE: Duration = Duration::from_millis(2500);

/// Le presse-papiers ouvert ; il se referme en partant.
struct Ouvert;

impl Ouvert {
    /// Un autre programme peut le tenir un instant. `proprietaire` : la fenêtre qui fournira les données à la demande.
    #[allow(unsafe_code)]
    fn essayer(proprietaire: Option<HWND>) -> Option<Self> {
        for _ in 0..25 {
            // SAFETY : la fenêtre, s'il y en a une, est à ce fil et vit pendant tout l'emprunt.
            if unsafe { OpenClipboard(proprietaire) }.is_ok() {
                return Some(Self);
            }
            sleep(Duration::from_millis(20));
        }
        None
    }

    #[allow(unsafe_code)]
    fn vider(&self) -> bool {
        // SAFETY : le presse-papiers est ouvert par ce fil, `self` le prouve.
        unsafe { EmptyClipboard() }.is_ok()
    }

    fn poser(&self, format: u32, donnee: &Donnee) -> bool {
        match donnee {
            Donnee::Octets(octets) => rendre(format, octets),
            Donnee::Metafichier(octets) => rendre_metafichier(octets),
        }
    }

    /// Demande aux historiques, celui de Windows compris, de ne pas garder ce qui vient d'être posé.
    #[allow(unsafe_code)]
    fn rester_discret(&self) {
        for nom in [
            w!("ExcludeClipboardContentFromMonitorProcessing"),
            w!("CanIncludeInClipboardHistory"),
            w!("CanUploadToCloudClipboard"),
        ] {
            // SAFETY : `nom` est une constante terminée par un zéro.
            let format = unsafe { RegisterClipboardFormatW(nom) };
            if format != 0 {
                rendre(format, &0u32.to_le_bytes());
            }
        }
    }
}

impl Drop for Ouvert {
    #[allow(unsafe_code)]
    fn drop(&mut self) {
        // SAFETY : ouvert par ce fil dans `essayer`, et une seule fois.
        let _ = unsafe { CloseClipboard() };
    }
}

enum Donnee {
    Octets(Vec<u8>),
    Metafichier(Vec<u8>),
}

/// Tout ce que le presse-papiers contenait et qui peut y revenir.
pub struct Contenu(Vec<(u32, Donnee)>);

/// Confie une copie d'`octets` au presse-papiers, ouvert par ce fil ou en train de demander ce format.
#[allow(unsafe_code)]
fn rendre(format: u32, octets: &[u8]) -> bool {
    // SAFETY : un bloc neuf, à nous jusqu'à ce que Windows l'accepte.
    let Ok(bloc) = (unsafe { GlobalAlloc(GMEM_MOVEABLE, octets.len()) }) else {
        return false;
    };
    // SAFETY : le bloc vient d'être alloué ; un pointeur nul est écarté juste après.
    let place = unsafe { GlobalLock(bloc) };
    let pose = !place.is_null() && {
        // SAFETY : `place` désigne au moins `octets.len()` octets, à nous seuls ; il n'est plus lu après `GlobalUnlock`.
        unsafe {
            std::ptr::copy_nonoverlapping(octets.as_ptr(), place.cast::<u8>(), octets.len());
            let _ = GlobalUnlock(bloc);
        }
        // SAFETY : Windows prend le bloc s'il l'accepte ; sinon, il est libéré ci-dessous.
        unsafe { SetClipboardData(format, Some(HANDLE(bloc.0))) }.is_ok()
    };
    if !pose {
        // SAFETY : Windows n'a pas pris le bloc : il est encore à nous.
        let _ = unsafe { GlobalFree(Some(bloc)) };
    }
    pose
}

#[allow(unsafe_code)]
fn rendre_metafichier(octets: &[u8]) -> bool {
    // SAFETY : `octets` vient de `GetEnhMetaFileBits` ; Windows en fait sa propre copie.
    let dessin = unsafe { SetEnhMetaFileBits(octets) };
    if dessin.is_invalid() {
        return false;
    }
    // SAFETY : Windows prend le dessin s'il l'accepte ; sinon, il est effacé ci-dessous.
    let pose = unsafe { SetClipboardData(METAFICHIER, Some(HANDLE(dessin.0))) }.is_ok();
    if !pose {
        // SAFETY : le dessin est encore à nous.
        let _ = unsafe { DeleteEnhMetaFile(Some(dessin)) };
    }
    pose
}

/// Une copie d'un format, s'il est un bloc de mémoire. Le presse-papiers est ouvert par ce fil.
#[allow(unsafe_code)]
fn octets_de(format: u32, _ouvert: &Ouvert) -> Option<Vec<u8>> {
    // SAFETY : le presse-papiers est ouvert ; le bloc rendu reste au presse-papiers, il n'est que lu ici.
    let bloc = HGLOBAL(unsafe { GetClipboardData(format) }.ok()?.0);
    // SAFETY : un bloc du presse-papiers ; pour autre chose, Windows rend zéro.
    let taille = unsafe { GlobalSize(bloc) };
    if taille == 0 || taille > OCTETS_MAX {
        return None;
    }
    // SAFETY : même bloc ; un pointeur nul est écarté juste après.
    let place = unsafe { GlobalLock(bloc) };
    if place.is_null() {
        return None;
    }
    // SAFETY : `place` désigne `taille` octets, verrouillés jusqu'à `GlobalUnlock`, qui suit la copie.
    unsafe {
        let copie = std::slice::from_raw_parts(place.cast::<u8>(), taille).to_vec();
        let _ = GlobalUnlock(bloc);
        Some(copie)
    }
}

#[allow(unsafe_code)]
fn octets_du_metafichier(_ouvert: &Ouvert) -> Option<Vec<u8>> {
    // SAFETY : le presse-papiers est ouvert ; le dessin lui reste.
    let dessin = HENHMETAFILE(unsafe { GetClipboardData(METAFICHIER) }.ok()?.0);
    // SAFETY : sans tampon, Windows ne rend que la taille.
    let taille = unsafe { GetEnhMetaFileBits(dessin, None) } as usize;
    if taille == 0 || taille > OCTETS_MAX {
        return None;
    }
    let mut octets = vec![0; taille];
    // SAFETY : le tampon a la taille demandée.
    let ecrits = unsafe { GetEnhMetaFileBits(dessin, Some(&mut octets)) } as usize;
    (ecrits == taille).then_some(octets)
}

#[allow(unsafe_code)]
fn lie_a_son_logiciel(format: u32) -> bool {
    let mut nom = [0u16; 64];
    // SAFETY : Windows écrit au plus la taille du tampon ; un format sans nom rend zéro.
    let taille = unsafe { GetClipboardFormatNameW(format, &mut nom) };
    let nom = String::from_utf16_lossy(
        nom.get(..usize::try_from(taille).unwrap_or(0))
            .unwrap_or_default(),
    );
    LIES_A_LEUR_LOGICIEL.contains(&nom.as_str())
}

/// Met tout de côté ; rien si le presse-papiers est occupé, ou trop plein pour être remis ensuite.
#[allow(unsafe_code)]
pub fn mettre_de_cote() -> Option<Contenu> {
    let ouvert = Ouvert::essayer(None)?;
    let mut formats = Vec::new();
    let mut format = 0;
    loop {
        // SAFETY : le presse-papiers est ouvert ; zéro dit la fin de la liste.
        format = unsafe { EnumClipboardFormats(format) };
        if format == 0 {
            break;
        }
        formats.push(format);
    }
    let (mut contenu, mut total) = (Vec::new(), 0usize);
    for format in formats {
        if LAISSES.contains(&format) || PRIVES.contains(&format) || lie_a_son_logiciel(format) {
            continue;
        }
        let donnee = if format == METAFICHIER {
            octets_du_metafichier(&ouvert).map(|o| (o.len(), Donnee::Metafichier(o)))
        } else {
            octets_de(format, &ouvert).map(|o| (o.len(), Donnee::Octets(o)))
        };
        if let Some((taille, donnee)) = donnee {
            total = total.saturating_add(taille);
            if total > OCTETS_MAX {
                return None;
            }
            contenu.push((format, donnee));
        }
    }
    Some(Contenu(contenu))
}

/// Remet ce qui avait été mis de côté, à la place de ce qui y est.
pub fn remettre(contenu: &Contenu) -> bool {
    let Some(ouvert) = Ouvert::essayer(None) else {
        return false;
    };
    if !ouvert.vider() {
        return false;
    }
    let mut tout = true;
    for (format, donnee) in &contenu.0 {
        tout &= ouvert.poser(*format, donnee);
    }
    if !contenu.0.is_empty() {
        ouvert.rester_discret();
    }
    tout
}

/// Change à chaque écriture, d'où qu'elle vienne.
#[allow(unsafe_code)]
pub fn numero() -> u32 {
    // SAFETY : fonction sans paramètre, qui ne fait que lire un compteur.
    unsafe { GetClipboardSequenceNumber() }
}

pub fn lire() -> Option<String> {
    let ouvert = Ouvert::essayer(None)?;
    let octets = octets_de(TEXTE, &ouvert)?;
    let unites: Vec<u16> = octets
        .as_chunks::<2>()
        .0
        .iter()
        .map(|paire| u16::from_le_bytes(*paire))
        .take_while(|unite| *unite != 0)
        .collect();
    Some(String::from_utf16_lossy(&unites))
}

fn en_utf16(texte: &str) -> Vec<u8> {
    texte
        .encode_utf16()
        .chain([0])
        .flat_map(u16::to_le_bytes)
        .collect()
}

/// Laisse `texte` à l'utilisateur, comme s'il l'avait copié.
pub fn deposer(texte: &str) -> bool {
    Ouvert::essayer(None).is_some_and(|ouvert| ouvert.vider() && rendre(TEXTE, &en_utf16(texte)))
}

/// Le texte offert par ce fil, et sa première lecture.
struct Propose {
    texte: Vec<u8>,
    lecture: Option<Lecture>,
}

#[derive(Clone, Copy)]
struct Lecture {
    quand: Instant,
    /// Le processus qui a lu, quand Windows le dit.
    par: Option<u32>,
}

thread_local! {
    static PROPOSE: RefCell<Option<Propose>> = const { RefCell::new(None) };
}

/// Le processus dont une fenêtre tient le presse-papiers ouvert en ce moment.
#[allow(unsafe_code)]
fn lecteur() -> Option<u32> {
    // SAFETY : fonction sans paramètre ; pas de fenêtre donne une erreur.
    let fenetre = unsafe { GetOpenClipboardWindow() }.ok()?;
    let mut processus = 0;
    // SAFETY : `processus` vit pendant l'appel ; une fenêtre disparue le laisse à zéro.
    unsafe { GetWindowThreadProcessId(fenetre, Some(&raw mut processus)) };
    (processus != 0).then_some(processus)
}

/// La fenêtre qui fournit le texte. Windows l'appelle quand un logiciel le lit, presse-papiers déjà ouvert par lui.
#[allow(unsafe_code)]
extern "system" fn fournir(fenetre: HWND, message: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    if message == WM_RENDERFORMAT && w.0 == TEXTE as usize {
        PROPOSE.with(|propose| {
            if let Ok(mut propose) = propose.try_borrow_mut()
                && let Some(propose) = propose.as_mut()
                && rendre(TEXTE, &propose.texte)
            {
                propose.lecture.get_or_insert(Lecture {
                    quand: Instant::now(),
                    par: lecteur(),
                });
            }
        });
        return LRESULT(0);
    }
    // SAFETY : les paramètres sont ceux que Windows vient de donner.
    unsafe { DefWindowProcW(fenetre, message, w, l) }
}

/// Une fenêtre sans rien à l'écran, à ce fil ; elle disparaît en partant.
struct Fournisseur(HWND);

impl Fournisseur {
    #[allow(unsafe_code)]
    fn ouvrir() -> Option<Self> {
        const CLASSE: PCWSTR = w!("AriaPlumeSelection");
        // SAFETY : le module de l'exe lui-même, qui reste chargé.
        let module = unsafe { GetModuleHandleW(None) }.ok()?;
        let classe = WNDCLASSW {
            lpfnWndProc: Some(fournir),
            hInstance: module.into(),
            lpszClassName: CLASSE,
            ..WNDCLASSW::default()
        };
        // SAFETY : `classe` vit pendant l'appel et ses pointeurs sont des constantes. Déjà inscrite, elle est refusée, et
        // celle d'avant sert.
        unsafe { RegisterClassW(&raw const classe) };
        // SAFETY : une fenêtre de messages de la classe ci-dessus, sans parent à l'écran, menu ni donnée.
        let fenetre = unsafe {
            CreateWindowExW(
                WINDOW_EX_STYLE(0),
                CLASSE,
                PCWSTR::null(),
                WINDOW_STYLE(0),
                0,
                0,
                0,
                0,
                Some(HWND_MESSAGE),
                None,
                Some(module.into()),
                None,
            )
        };
        fenetre.ok().map(Self)
    }

    #[allow(unsafe_code)]
    fn possede_le_presse_papiers(&self) -> bool {
        // SAFETY : fonction sans paramètre ; sans propriétaire, elle rend une erreur.
        unsafe { GetClipboardOwner() }.is_ok_and(|proprietaire| proprietaire == self.0)
    }

    /// Laisse passer les demandes de Windows pendant un court instant.
    #[allow(unsafe_code)]
    fn ecouter(&self) {
        // SAFETY : aucun objet attendu, seulement les messages de ce fil.
        unsafe { MsgWaitForMultipleObjects(None, false, 20, QS_ALLINPUT) };
        let mut message = MSG::default();
        // SAFETY : `message` vit pendant chaque appel, et ce fil n'a pas d'autre fenêtre.
        unsafe {
            while PeekMessageW(&raw mut message, None, 0, 0, PM_REMOVE).as_bool() {
                DispatchMessageW(&raw const message);
            }
        }
    }
}

impl Drop for Fournisseur {
    #[allow(unsafe_code)]
    fn drop(&mut self) {
        // SAFETY : la fenêtre est à ce fil, et n'est détruite qu'ici.
        let _ = unsafe { DestroyWindow(self.0) };
        PROPOSE.set(None);
    }
}

/// Offre `texte`, appelle `frapper` (Ctrl+V), et attend de savoir si `processus` l'a lu. L'ancien contenu est perdu : à
/// [`mettre_de_cote`] avant.
#[allow(unsafe_code)]
pub fn offrir(texte: &str, processus: u32, frapper: impl FnOnce() -> bool) -> Offre {
    let Some(fournisseur) = Fournisseur::ouvrir() else {
        return Offre::Refuse;
    };
    PROPOSE.set(Some(Propose {
        texte: en_utf16(texte),
        lecture: None,
    }));
    {
        let Some(ouvert) = Ouvert::essayer(Some(fournisseur.0)) else {
            return Offre::Refuse;
        };
        if !ouvert.vider() {
            return Offre::Refuse;
        }
        // SAFETY : sans donnée, Windows la demandera à la fenêtre qui possède le presse-papiers. Un succès rend alors un
        // bloc nul, que la bibliothèque prend pour une erreur : c'est la lecture qui dira si le texte est là.
        let _ = unsafe { SetClipboardData(TEXTE, None) };
        ouvert.rester_discret();
    }
    if !frapper() {
        return Offre::Refuse;
    }
    let frappe = Instant::now();
    loop {
        fournisseur.ecouter();
        let lecture = PROPOSE.with_borrow(|p| p.as_ref().and_then(|p| p.lecture));
        let a_nous = fournisseur.possede_le_presse_papiers();
        match lecture {
            Some(Lecture { quand, par }) => {
                let attente = if par == Some(processus) {
                    APRES_LA_FRAPPE
                } else {
                    APRES_UN_INCONNU
                };
                if !a_nous {
                    return Offre::Remplace;
                }
                if frappe.elapsed() >= attente && quand.elapsed() >= APRES_LA_LECTURE {
                    return Offre::Pris;
                }
            }
            None if !a_nous || frappe.elapsed() >= SANS_LECTURE => return Offre::Ignore,
            None => {}
        }
    }
}

/// Ces essais écrivent dans un presse-papiers à part, celui d'une station de fenêtres créée pour eux : jamais dans celui
/// de la personne qui les lance.
#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Mutex, MutexGuard, OnceLock, PoisonError};
    use windows::Win32::System::StationsAndDesktops::{
        CreateDesktopW, CreateWindowStationW, DESKTOP_CONTROL_FLAGS, HDESK, SetProcessWindowStation,
        SetThreadDesktop,
    };

    const TOUS_LES_DROITS: u32 = 0x1000_0000;

    #[derive(Clone, Copy)]
    struct Bureau(HDESK);
    // SAFETY : un numéro de bureau, valable dans tout le processus ; il n'est jamais fermé.
    #[allow(unsafe_code)]
    unsafe impl Send for Bureau {}
    // SAFETY : comme ci-dessus.
    #[allow(unsafe_code)]
    unsafe impl Sync for Bureau {}

    fn a_part() -> MutexGuard<'static, ()> {
        static BUREAU: OnceLock<Bureau> = OnceLock::new();
        static UN_A_LA_FOIS: Mutex<()> = Mutex::new(());
        let tour = UN_A_LA_FOIS.lock().unwrap_or_else(PoisonError::into_inner);
        // SAFETY : une station et un bureau neufs, sans nom partagé ; aucun essai n'a de fenêtre avant ce passage. Un échec
        // arrête l'essai avant tout accès au presse-papiers.
        #[allow(unsafe_code)]
        let bureau = BUREAU.get_or_init(|| unsafe {
            let station = CreateWindowStationW(PCWSTR::null(), 0, TOUS_LES_DROITS, None).unwrap();
            SetProcessWindowStation(station).unwrap();
            let droits = TOUS_LES_DROITS;
            let bureau = CreateDesktopW(
                w!("essai"),
                PCWSTR::null(),
                None,
                DESKTOP_CONTROL_FLAGS(0),
                droits,
                None,
            );
            Bureau(bureau.unwrap())
        });
        // SAFETY : ce fil n'a encore aucune fenêtre.
        #[allow(unsafe_code)]
        unsafe { SetThreadDesktop(bureau.0) }.unwrap();
        tour
    }

    fn poser(formats: &[(u32, &[u8])]) {
        let ouvert = Ouvert::essayer(None).unwrap();
        assert!(ouvert.vider());
        for (format, octets) in formats {
            assert!(rendre(*format, octets));
        }
    }

    fn octets(format: u32) -> Option<Vec<u8>> {
        octets_de(format, &Ouvert::essayer(None).unwrap())
    }

    #[allow(unsafe_code)]
    fn format(nom: PCWSTR) -> u32 {
        // SAFETY : un nom constant, terminé par un zéro.
        unsafe { RegisterClipboardFormatW(nom) }
    }

    #[test]
    fn le_contenu_revient_format_par_format() {
        let _tour = a_part();
        let html = format(w!("HTML Format"));
        let lie = format(w!("DataObject"));
        poser(&[
            (TEXTE, &en_utf16("gras é 😀")),
            (html, b"<b>gras</b>"),
            (lie, b"1234"),
        ]);
        let contenu = mettre_de_cote().unwrap();
        let avant = numero();
        assert!(deposer("autre chose"));
        assert_ne!(numero(), avant);
        assert_eq!(lire().as_deref(), Some("autre chose"));
        assert_eq!(octets(html), None);
        assert!(remettre(&contenu));
        assert_eq!(lire().as_deref(), Some("gras é 😀"));
        assert!(octets(html).unwrap().starts_with(b"<b>gras</b>"));
        assert_eq!(octets(lie), None, "un format lié à son logiciel ne revient pas");
        assert!(octets(format(w!("ExcludeClipboardContentFromMonitorProcessing"))).is_some());
    }

    #[test]
    fn un_presse_papiers_vide_ou_sans_texte_se_garde_aussi() {
        let _tour = a_part();
        poser(&[]);
        let vide = mettre_de_cote().unwrap();
        assert!(deposer("x"));
        assert!(remettre(&vide));
        assert_eq!(lire(), None);
        // Une image d'un point : entête de 40 octets, puis la couleur.
        let mut image = vec![0u8; 44];
        for (place, valeur) in [(0, 40u8), (4, 1), (8, 1), (12, 1), (14, 32)] {
            image[place] = valeur;
        }
        poser(&[(8, &image)]);
        assert_eq!(lire(), None);
        let garde = mettre_de_cote().unwrap();
        assert!(deposer("x") && remettre(&garde));
        assert!(octets(8).unwrap().starts_with(&image));
    }

    /// Un logiciel qui colle : il lit le presse-papiers depuis un autre fil.
    fn lire_ailleurs(apres: Duration) -> std::thread::JoinHandle<Option<String>> {
        std::thread::spawn(move || {
            sleep(apres);
            lire()
        })
    }

    #[test]
    fn un_texte_offert_est_donne_a_celui_qui_le_lit() {
        let _tour = a_part();
        poser(&[]);
        let mut lecteur = None;
        let debut = Instant::now();
        let offre = offrir("corrigé\r\nici", 1, || {
            lecteur = Some(lire_ailleurs(Duration::from_millis(1200)));
            true
        });
        // Lent, il reçoit quand même le bon texte : on l'a attendu.
        assert_eq!(offre, Offre::Pris);
        assert!(debut.elapsed() >= Duration::from_millis(1200));
        assert_eq!(
            lecteur.unwrap().join().unwrap().as_deref(),
            Some("corrigé\r\nici")
        );
    }

    #[test]
    fn un_texte_que_personne_ne_lit_le_dit() {
        let _tour = a_part();
        assert_eq!(offrir("perdu", 1, || true), Offre::Ignore);
        assert_eq!(offrir("perdu", 1, || false), Offre::Refuse);
        assert!(deposer("gardé"));
        assert_eq!(lire().as_deref(), Some("gardé"));
    }

    #[test]
    fn un_autre_programme_qui_copie_garde_le_presse_papiers() {
        let _tour = a_part();
        let offre = offrir("corrigé", 1, || {
            std::thread::spawn(|| {
                assert_eq!(lire().as_deref(), Some("corrigé"));
                assert!(deposer("à lui"));
            });
            true
        });
        assert_eq!(offre, Offre::Remplace);
        assert_eq!(lire().as_deref(), Some("à lui"));
    }
}
