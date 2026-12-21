import catalog from './locale-catalog.mjs';
let language='auto';

export function normalizeLanguage(value) {
  return typeof value==='string' && Object.hasOwn(catalog,value) ? value : 'auto';
}
export function setLanguage(value) {
  return language=normalizeLanguage(value);
}

export const t=key=> (language==='auto' ? globalThis.chrome?.i18n?.getMessage(key) : catalog[language][key])
  || catalog.en[key] || key;

const storage=globalThis.chrome?.storage;
let changed=false;
export const languageReady=Promise.resolve(storage?.local?.get('uiLanguage')).then(value=>
  changed ? language : setLanguage(value?.uiLanguage),()=>language);
storage?.onChanged?.addListener((changes,area)=>{
  if(area==='local' && changes.uiLanguage) {
    changed=true;
    setLanguage(changes.uiLanguage.newValue);
  }
});
