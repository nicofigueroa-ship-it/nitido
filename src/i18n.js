// Picks the language of Thunderbird, or English. The texts are in lang/.
const UI_LANGUAGE = window.messenger?.i18n.getUILanguage() || window.FORCE_LANG || navigator.language;
const LANG = UI_LANGUAGE.slice(0, 2) in STRINGS ? UI_LANGUAGE.slice(0, 2) : "en";
// English follows the regional settings of the system, which decide between 12/22 and 22/12.
const LOCALE = LANG === "es" ? "es-CL" : LANG === "en" ? undefined : UI_LANGUAGE;
const T = STRINGS[LANG];
