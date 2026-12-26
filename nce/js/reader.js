// Resources follow the reviewed upstream revision, independent of Pages base path.
const upstream = 'https://raw.githubusercontent.com/LiDuoMiao/new-concept-english/636fad31678924a7ffea655c1ec11acf9b4d3c65/';
const mediaStatus = document.getElementById('mediaStatus');
const materials = document.getElementById('resources');
document.getElementById('returnHome').onclick = () => {
  const host = window.frameElement?.closest('dialog');
  if (host) host.close();
  else location.href = '../';
};
document.getElementById('backToText').onclick = () => {
  document.body.classList.remove('reading-material');
  materials.setAttribute('aria-expanded', 'false');
  materials.focus();
};

// Strings interpolated into upstream templates must stay text.
function escapeReaderText(value) {
  return typeof value === 'string'
    ? value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
      .replaceAll('"','&quot;').replaceAll("'",'&#39;')
    : value;
}
function safeReaderData(data) {
  return JSON.parse(JSON.stringify(data), (_, value) => escapeReaderText(value));
}
const preferences = {
  getItem: key => localStorage.getItem('wordloop:nce:' + key),
  setItem: (key, value) => localStorage.setItem('wordloop:nce:' + key, value)
};

let pdfLibraryPromise;
function loadPdfLibrary(){
  if(window.pdfjsLib)return Promise.resolve();
  if(!pdfLibraryPromise)pdfLibraryPromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    const timer=setTimeout(()=>{script.remove();pdfLibraryPromise=null;reject(Error('PDF组件加载超时'))},12000);
    script.onload=()=>{clearTimeout(timer);window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';resolve()};
    script.onerror=()=>{clearTimeout(timer);pdfLibraryPromise=null;reject(Error('PDF组件加载失败'))};
    document.head.append(script);
  });
  return pdfLibraryPromise;
}
function fetchNceResource(url,options={}){
  const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),12000);
  return fetch(url,{...options,signal:ctrl.signal}).finally(()=>clearTimeout(timer));
}
