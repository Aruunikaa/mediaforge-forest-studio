(() => {
'use strict';
const $=s=>document.querySelector(s), content=$('#content');
const titles={home:['Dashboard','Private tools for EPUB production.'],regex:['Smart Regex','Test and replace HTML patterns locally.'],pdfcapture:['PDF Table Capture','Detect and capture tables containing selectable PDF text.'],textcontinuity:['Text Continuity Repair','Compare PDF reference text with EPUB content before making safe repairs.'],poetry:['Poetry Line Restorer','Restore poem line breaks by comparing a source PDF and converted EPUB.'],cmyk:['CMYK to RGB','Convert image files for screen workflows.'],footnotes:['Footnote Manager','Inspect and manage footnote candidates inside EPUB files.']};
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600)};
function go(id){document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.page===id));$('#heading').textContent=titles[id][0];$('#lede').textContent=titles[id][1];render[id]();enhanceFileInputs();}
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>go(b.dataset.page));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const copyText=async(value,label='Text')=>{try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(value);else{const t=document.createElement('textarea');t.value=value;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();if(!document.execCommand('copy'))throw Error('Copy failed');t.remove();}toast(label+' copied.');}catch(e){toast('Clipboard unavailable.');}};
const enhanceFileInputs=()=>{content.querySelectorAll('input[type=file]').forEach(input=>{if(input.dataset.mfEnhanced)return;input.dataset.mfEnhanced='1';let zone=input.closest('.drop,.mf-file-zone');if(!zone){zone=document.createElement('div');zone.className='mf-file-zone';input.parentNode.insertBefore(zone,input);zone.appendChild(input);}else zone.classList.add('mf-file-zone');if(!zone.querySelector('.mf-drop-hint')){const hint=document.createElement('small');hint.className='mf-drop-hint';hint.textContent='Choose File atau drag & drop file dari File Explorer ke area ini.';zone.appendChild(hint);}['dragenter','dragover'].forEach(type=>zone.addEventListener(type,e=>{e.preventDefault();zone.classList.add('drag-active');}));['dragleave','drop'].forEach(type=>zone.addEventListener(type,e=>{e.preventDefault();zone.classList.remove('drag-active');}));zone.addEventListener('drop',e=>{const files=[...e.dataTransfer.files];if(!files.length)return;const dt=new DataTransfer();files.forEach(f=>dt.items.add(f));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));toast(`${files.length} file dimasukkan.`);});});};
const download=(blob,name)=>{const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
const render={};
render.home=()=>{content.innerHTML=`<div class="hero"><h2>Make the work flow.</h2><p>MediaForge is moving to a local-first web app. Your documents stay on your device. No AI processing and no document uploads.</p></div><div class="grid">
${[['regex','⌘','Smart Regex','Test regex patterns and replacements'],['poetry','≋','Poetry Line Restorer','PDF and EPUB line alignment'],['cmyk','◉','CMYK to RGB','Convert images for screen use'],['footnotes','▤','Footnote Manager','Scan EPUB footnote candidates'],['pdfcapture','▦','PDF Table Capture','Capture tables with selectable PDF text'],['textcontinuity','⇄','Text Continuity Repair','Compare PDF reference and EPUB text']].map(x=>`<button class="feature" data-go="${x[0]}"><span>${x[1]}</span><strong>${x[2]}</strong><small>${x[3]}</small></button>`).join('')}</div><section class="panel" style="margin-top:18px"><h2>Privacy status</h2><div class="row"><div class="metric"><b>0</b><small>AI requests</small></div><div class="metric"><b>0</b><small>Document uploads</small></div><div class="metric"><b>Local</b><small>Processing model</small></div></div><p class="hint">Local-first migration build. Poetry Line Restorer and Footnote Manager now have browser-side EPUB/PDF engines; validate outputs with EPUBCheck and real books before production.</p></section>`;content.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));};
// Smart Regex: local port of the desktop HTML pattern analyzer.
function splitRegexSamples(source){
 const lines=source.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>=2 && lines.every(line=>line.includes('<')&&line.includes('>')&&(/<\/[A-Za-z][^>]*>\s*$/.test(line)||/\/\s*>\s*$/.test(line))))return lines;
 const value=source.trim();return value?[value]:[];
}
const RX_TOKEN_RE=/<!--[\s\S]*?-->|<![^>]*>|<[^>]+>|[^<]+/g;
const RX_TAG_NAME_RE=/<\s*(\/?)\s*([A-Za-z][\w:.-]*)/;
function rxTokens(fragment){return (fragment.match(RX_TOKEN_RE)||[]).filter(t=>t.trim());}
function rxIsTag(token){return token.startsWith('<');}
function rxSignature(token){
 if(!rxIsTag(token))return '#text';
 if(token.startsWith('<!--'))return '#comment';
 const m=token.match(RX_TAG_NAME_RE);return m?`${m[1]}${m[2].toLowerCase()}`:'#markup';
}
function rxEscapeLiteral(value){return value.split(/(\s+)/).filter(Boolean).map(x=>/^\s+$/.test(x)?'\\s+':x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('');}
function rxCommonPrefix(values){
 const limit=Math.min(...values.map(v=>v.length));let i=0;
 while(i<limit&&values.every(v=>v[i]===values[0][i]))i++;
 return values[0].slice(0,i);
}
function rxCommonSuffix(values,prefixLen){
 const max=Math.min(...values.map(v=>v.length-prefixLen));let i=0;
 while(i<max&&values.every(v=>v[v.length-i-1]===values[0][values[0].length-i-1]))i++;
 return i?values[0].slice(values[0].length-i):'';
}
function rxVariableClass(middles,inTag){
 const present=middles.filter(Boolean);if(!present.length)return '';
 const quantifier=present.length===middles.length?'+':'*';
 for(const [full,cls] of [[/^\d+$/,'\\d'],[/^[A-Za-z]+$/,'[A-Za-z]'],[/^[A-Za-z0-9_-]+$/,'[A-Za-z0-9_-]']]){
  if(present.every(v=>full.test(v)))return cls+quantifier;
 }
 return (inTag?`[^<>"']`:'[^<]')+quantifier+'?';
}
function rxVariableRegex(values){
 const first=values[0];if(values.every(v=>v===first))return rxEscapeLiteral(first);
 const inTag=rxIsTag(first);
 if(!inTag&&values.every(v=>/^\s*\d+\s*$/.test(v)))return '\\s*\\d+\\s*';
 let prefix=rxCommonPrefix(values),suffix=rxCommonSuffix(values,prefix.length);
 while(prefix&&/\d/.test(prefix.at(-1)))prefix=prefix.slice(0,-1);
 while(suffix&&/\d/.test(suffix[0]))suffix=suffix.slice(1);
 const middles=values.map(v=>v.slice(prefix.length,suffix? v.length-suffix.length:undefined));
 return rxEscapeLiteral(prefix)+rxVariableClass(middles,inTag)+rxEscapeLiteral(suffix);
}
function rxSingleTokenPattern(token){
 if(rxIsTag(token))return rxEscapeLiteral(token);
 let out='',cursor=0;for(const m of token.matchAll(/\d+/g)){
  out+=rxEscapeLiteral(token.slice(cursor,m.index))+'\\d+';cursor=m.index+m[0].length;
 }
 return out+rxEscapeLiteral(token.slice(cursor));
}
function rxJoin(parts,tokens){
 let out=parts[0]||'';for(let i=1;i<parts.length;i++){if(rxIsTag(tokens[i-1])&&rxIsTag(tokens[i]))out+='\\s*';out+=parts[i];}return out;
}
function rxCategory(samples,aligned){
 const joined=samples.join('\n').toLowerCase(),multi=samples.length>1&&aligned,warnings=[];
 let category,confidence,note;
 if(/page[-_ ]?(?:number|num|no|break)|pagenum|halaman/.test(joined)){category='Page number';confidence=multi?.88:.72;note='Class names, ids or text point to page-number markup.';}
 else if(/footer|foot[-_ ]?er/.test(joined)){category='Footer';confidence=multi?.87:.70;note='Markers point to a footer element.';}
 else if(/header|head[-_ ]?er/.test(joined)){category='Header';confidence=multi?.87:.70;note='Markers point to a header element.';}
 else if(/calibre\d*/.test(joined)&&/>\s*\d+\s*</.test(joined)){category='Possible page number';confidence=multi?.80:.68;note="A Calibre class wraps a number. It may be a page number or content numbering.";warnings.push('Confirm the numbers are page numbers, not list numbering or part of the text.');}
 else if(multi){category='Repeated HTML element';confidence=.91;note='The examples share one structure; differing parts are treated as variable.';}
 else{category='HTML pattern';confidence=.62;note='Built from one pasted structure. Check its match scope before changing a document.';}
 if(samples.length===1)warnings.push('Built from one example. Paste several variations so fixed and changing parts can be told apart.');
 if(samples.length>1&&!aligned){warnings.push("The examples don't share one structure, so the first example was used as the base pattern.");confidence=Math.min(confidence,.52);}
 return {category,confidence,note,warnings};
}
function generateSmartRegex(source){
 const samples=splitRegexSamples(source);
 const rows=samples.map(rxTokens).filter(row=>row.length);
 if(!rows.length)throw Error('Paste at least one HTML fragment first.');
 const first=rows[0],signature=first.map(rxSignature);
 const aligned=rows.length>1&&rows.slice(1).every(row=>row.length===first.length&&row.every((t,i)=>rxSignature(t)===signature[i]));
 const parts=aligned?first.map((_,i)=>rxVariableRegex(rows.map(row=>row[i]))):first.map(rxSingleTokenPattern);
 const pattern=rxJoin(parts,first),meta=rxCategory(samples,aligned);
 let compiled;try{compiled=new RegExp(pattern,'s');}catch(e){throw Error('Generated Regex is invalid: '+e.message);}
 if(compiled.test(''))throw Error('Generated Regex can match empty text. Please inspect the pasted HTML.');
 const matched=samples.filter(sample=>compiled.test(sample)).length;
 if(!matched){meta.warnings.push("The generated pattern doesn't match the examples yet.");meta.confidence=Math.min(meta.confidence,.35);}
 else if(matched<samples.length){meta.warnings.push('Not every example matches the generated pattern.');meta.confidence=Math.min(meta.confidence,.55);}
 return {pattern,samples,matched,...meta};
}
render.regex=()=>{
content.innerHTML=`<section class="panel"><h2>Smart Regex</h2><p class="hint">Paste one or more HTML fragments. The analyzer will infer a reusable Regex locally, then preview the replacement. Original source is never modified.</p>
<label class="field"><span>Import HTML / XHTML / TXT (optional)</span><input class="input" type="file" id="regexFiles" accept=".html,.htm,.xhtml,.txt,text/html,text/plain,application/xhtml+xml" multiple></label><label class="field"><span>HTML examples / Source HTML</span><textarea id="src" rows="8" placeholder="Paste repeated EPUB fragments here, ideally one example per line..."></textarea></label>
<div class="row"><button class="btn primary" id="analyze">Analyze HTML & Generate Regex</button><button class="btn" id="clear">Clear</button><span class="hint" id="rxscore">Ready to analyze</span></div>
<div class="grid"><div><label class="field"><span>Find Regex (auto-generated)</span><textarea id="find" rows="4" placeholder="Generated Regex appears here..."></textarea></label><button class="btn" id="copyFind">Copy Find</button></div><div><label class="field"><span>Replace with</span><textarea id="replace" rows="4" placeholder="Leave empty to remove matches"></textarea></label><button class="btn" id="copyReplace">Copy Replace</button></div></div>
<p class="hint" id="rxnote">Category and analysis notes will appear here.</p>
<div class="row"><label class="check"><input type="checkbox" id="global" checked> Global</label><label class="check"><input type="checkbox" id="case"> Case insensitive</label><button class="btn primary" id="run">Preview replacement</button><button class="btn" id="copy">Copy result</button></div>
<p class="hint" id="rxmeta">Paste HTML and click Analyze HTML & Generate Regex.</p><pre class="result" id="rxout">Result will appear here.</pre></section>`;
$('#regexFiles').addEventListener('change',async()=>{try{const files=[...$('#regexFiles').files];if(!files.length)return;const texts=await Promise.all(files.map(f=>f.text()));$('#src').value=texts.join('\n');toast(`${files.length} source file(s) loaded into Smart Regex.`);}catch(e){toast('Could not read source file: '+e.message);}});
$('#analyze').onclick=()=>{
 try{
  const result=generateSmartRegex($('#src').value);
  $('#find').value=result.pattern;$('#replace').value='';
  $('#rxscore').textContent=`${Math.round(result.confidence*100)}% heuristic score · ${result.samples.length} sample(s) · ${result.category}`;
  $('#rxnote').textContent=result.note+(result.warnings.length?' Warnings: '+result.warnings.join(' '):'');
  $('#rxmeta').textContent=`Generated pattern matches ${result.matched}/${result.samples.length} pasted sample(s). Review it before replacement.`;
  toast('Regex generated from HTML.');
 }catch(e){$('#rxscore').textContent='Analysis failed';$('#rxnote').textContent=e.message;toast(e.message);}
};
$('#run').onclick=()=>{
 try{
  const pattern=$('#find').value.trim();if(!pattern)throw Error('Find Regex is empty. Analyze HTML first or enter a pattern.');
  const flags=($('#global').checked?'g':'')+($('#case').checked?'i':'')+'s';
  const re=new RegExp(pattern,flags),src=$('#src').value;
  if(re.test(''))throw Error('Find Regex can match empty text and may touch every position. Make it more specific.');
  re.lastIndex=0;let count=0;const output=src.replace(re,()=>{count++;return $('#replace').value;});
  $('#rxout').textContent=output;$('#rxmeta').textContent=`${count} match(es) · Original source unchanged.`;
 }catch(e){$('#rxmeta').textContent=e.message;toast('Regex error: '+e.message);}
};
$('#clear').onclick=()=>{for(const id of ['src','find','replace'])$('#'+id).value='';$('#rxout').textContent='Result will appear here.';$('#rxscore').textContent='Ready to analyze';$('#rxnote').textContent='Category and analysis notes will appear here.';$('#rxmeta').textContent='Paste HTML and click Analyze HTML & Generate Regex.';};
const copyText=async(value,label)=>{try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(value);else{const t=document.createElement('textarea');t.value=value;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();if(!document.execCommand('copy'))throw Error('Copy command failed');t.remove();}toast(label+' copied.');}catch(e){toast('Clipboard unavailable.');}};
$('#copyFind').onclick=()=>copyText($('#find').value,'Find Regex');
$('#copyReplace').onclick=()=>copyText($('#replace').value,'Replace');
$('#copy').onclick=()=>copyText($('#rxout').textContent,'Result');
};
async function imageTool(mode){
content.innerHTML=`<section class="panel"><h2>${mode==='rotate'?'Image Rotator':'CMYK to RGB'}</h2>
<p class="hint">Choose image files. Processing happens locally in your browser. Original files are never overwritten.</p>
<div class="drop"><input class="file" type="file" id="imgs" accept="image/*" multiple><p class="hint">Multiple images supported. Unsupported or corrupt files will be reported individually.</p></div>
${mode==='rotate'?`<label class="field"><span>Angle (degrees)</span><input class="input" id="angle" type="number" value="90" step="0.5"></label><label class="field"><span>Background for rotated corners</span><select id="fill" class="input"><option value="transparent">Transparent</option><option value="white">White</option><option value="black">Black</option></select></label>`:
`<div class="warning"><b>Color conversion note:</b> the browser decodes supported CMYK images and applies its available color-profile handling, then the app writes an sRGB PNG. Embedded ICC profiles may be honored by the browser, but this is not a selectable ICC/CMYK proofing engine and results can vary by browser.</div><p class="hint">Output: PNG (sRGB canvas). Transparency is preserved where the browser decoder provides it. Original files and embedded source profiles are not modified.</p>`}
<button class="btn primary" id="process">Generate preview</button>
<div id="imgout" class="hint" style="margin-top:14px"></div>
<div id="imgpreview" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-top:16px"></div></section>`;
let outputUrls=[];
const cleanup=()=>{outputUrls.forEach(u=>URL.revokeObjectURL(u));outputUrls=[];};
const makePreviewCard=(file,blob,url,sourceUrl,w,h,outW,outH)=>{
 const card=document.createElement('article');
 card.style.cssText='border:1px solid var(--line,#dce4dc);border-radius:14px;padding:12px;background:var(--surface,#fff);min-width:0';
 const title=document.createElement('strong');title.textContent=file.name;title.style.cssText='display:block;overflow-wrap:anywhere;margin-bottom:8px';
 const pair=document.createElement('div');pair.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:8px';
 const makeSide=(label,src,dim)=>{
  const wrap=document.createElement('div');wrap.style.cssText='min-width:0';
  const cap=document.createElement('div');cap.textContent=label;cap.style.cssText='font-size:12px;font-weight:700;margin-bottom:5px';
  const img=document.createElement('img');img.src=src;img.alt=label+' preview';img.style.cssText='display:block;width:100%;height:180px;object-fit:contain;background: repeating-conic-gradient(#eee 0% 25%,#fff 0% 50%) 50%/16px 16px;border-radius:8px;border:1px solid #ddd';
  const size=document.createElement('small');size.textContent=dim;size.style.cssText='display:block;font-size:11px;color:var(--muted,#667)';wrap.append(cap,img,size);return wrap;
 };
 pair.append(makeSide('Original',sourceUrl,`${w} × ${h} px`),makeSide('Result',url,`${outW} × ${outH} px`));
 const actions=document.createElement('div');actions.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;flex-wrap:wrap';
 const info=document.createElement('small');info.textContent=`PNG · ${(blob.size/1024).toFixed(1)} KB`;
 const link=document.createElement('a');link.href=url;link.download=file.name.replace(/\.[^.]+$/,'')+(mode==='rotate'?'_rotated':'_rgb')+'.png';link.textContent='Download result';link.className='btn primary';link.style.cssText='text-decoration:none;display:inline-block';
 actions.append(info,link);card.append(title,pair,actions);return card;
};
$('#imgs').addEventListener('change',()=>{cleanup();$('#imgpreview').replaceChildren();$('#imgout').textContent='Selected files changed. Generate a new preview.';});
$('#process').onclick=async()=>{
 const files=[...$('#imgs').files];if(!files.length)return toast('Choose images first.');
 cleanup();const preview=$('#imgpreview');preview.replaceChildren();
 const box=$('#imgout');box.textContent='Generating local previews…';
 let done=0;const errors=[];
 for(const f of files){
  let bmp,sourceUrl;
  try{
   bmp=await createImageBitmap(f,{colorSpaceConversion:'default'});
   sourceUrl=URL.createObjectURL(f);
   let c=document.createElement('canvas'),x;
   if(mode==='rotate'){
    const angle=Number($('#angle').value);
    if(!Number.isFinite(angle))throw Error('Invalid rotation angle');
    const rad=angle*Math.PI/180;
    c.width=Math.max(1,Math.ceil(Math.abs(bmp.width*Math.cos(rad))+Math.abs(bmp.height*Math.sin(rad))));
    c.height=Math.max(1,Math.ceil(Math.abs(bmp.height*Math.cos(rad))+Math.abs(bmp.width*Math.sin(rad))));
    x=c.getContext('2d',{alpha:true,colorSpace:'srgb'});
    if(!x)throw Error('Browser cannot create a 2D canvas');
    if($('#fill').value!=='transparent'){x.fillStyle=$('#fill').value;x.fillRect(0,0,c.width,c.height);}
    x.translate(c.width/2,c.height/2);x.rotate(-rad);x.drawImage(bmp,-bmp.width/2,-bmp.height/2);
   }else{
    c.width=bmp.width;c.height=bmp.height;
    x=c.getContext('2d',{alpha:true,colorSpace:'srgb',willReadFrequently:true});
    if(!x)throw Error('Browser cannot create an sRGB canvas');
    x.drawImage(bmp,0,0);
    const pixels=x.getImageData(0,0,c.width,c.height,{colorSpace:'srgb'});
    x.putImageData(pixels,0,0);
   }
   const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
   if(!blob)throw Error('PNG export failed');
   const resultUrl=URL.createObjectURL(blob);outputUrls.push(resultUrl);
   preview.append(makePreviewCard(f,blob,resultUrl,sourceUrl,bmp.width,bmp.height,c.width,c.height));
   done++;
  }catch(e){if(sourceUrl)URL.revokeObjectURL(sourceUrl);errors.push(`${f.name}: ${e.message||e}`);console.error(e);}
  finally{if(bmp)bmp.close();}
 }
 box.textContent=`Preview ready: ${done}/${files.length} image(s). Check each result above, then use its Download result link.${errors.length?' Failed: '+errors.join(' | '):''}`;
 if(errors.length)toast(`Preview generated for ${done}; ${errors.length} failed.`);
 else toast(`Preview ready for ${done} image(s).`);
};
}
render.cmyk=()=>imageTool('cmyk');
render.poetry=()=>{
content.innerHTML=`<section class="panel"><h2>Restore poem line breaks</h2><p class="hint">Pair the original PDF with its converted EPUB. PDF extraction and EPUB editing run locally in this browser. The source files are never uploaded or overwritten.</p>
<label class="field"><span>Original PDF</span><input class="input" type="file" id="pdf" accept=".pdf,application/pdf"></label>
<label class="field"><span>Converted EPUB</span><input class="input" type="file" id="epub" accept=".epub,application/epub+zip"></label>
<label class="field"><span>Paragraph class filter (required)</span><input class="input" id="classes" placeholder="calibre5, calibre23, calibre25"><small class="hint">Wajib diisi. Pisahkan beberapa class dengan koma atau spasi. Hanya paragraf dengan salah satu class ini yang akan diproses.</small></label>
<label class="check" style="margin:10px 0"><input type="checkbox" id="restorePoetryLineBreaks"> Also restore PDF line breaks (enable only for poetry/verse, not prose)</label>
<div class="row"><button class="btn" id="analyzePoetry">Analyze alignment</button><button class="btn primary" id="restorePoetry" disabled>Create corrected EPUB</button></div>
<div id="poetryStats" class="hint" style="margin-top:12px"></div><div id="poetrySamples"></div><p class="hint" id="poetryStatus"></p></section>`;
let report=null;
const localName=e=>(e.localName||e.nodeName.split(':').pop()).toLowerCase();
const normMap=text=>{let chars='',offsets=[];for(let i=0;i<text.length;i++){const c=text[i];if(/[a-z0-9]/i.test(c)){chars+=c.toLocaleLowerCase();offsets.push(i);}}return {norm:chars,offsets};};
const parseClasses=value=>[...new Set(value.split(/[;,\s]+/).map(x=>x.trim().replace(/^\./,'')).filter(Boolean))];
const classMatch=(el,wanted)=>!wanted.length||((el.getAttribute('class')||'').split(/\s+/).some(c=>wanted.includes(c)));
async function loadPdfLines(file){
 const pdfjs=await import('./vendor/pdfjs/pdf.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.mjs',document.baseURI).href;
 const loadingTask=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())});
 const pdf=await loadingTask.promise,pages=[],paragraphRawStarts=[];
 try{
  for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){
   const page=await pdf.getPage(pageNo),tc=await page.getTextContent();
   const items=tc.items.filter(item=>typeof item.str==='string'&&item.str.trim()),grouped=[];
   for(const item of items){
    const tr=item.transform||[1,0,0,1,0,0],x=Number(tr[4])||0,y=Number(tr[5])||0,font=Math.max(1,Math.hypot(tr[2]||0,tr[3]||0));
    let line=grouped.find(row=>Math.abs(row.y-y)<=Math.max(2,Math.min(5,font*.28)));
    if(!line){line={y,items:[],font};grouped.push(line);}
    line.items.push({x,width:Number(item.width)||0,text:item.str,font});
   }
   grouped.sort((a,b)=>b.y-a.y);
   const fontSizes=grouped.flatMap(row=>row.items.map(item=>item.font)).filter(Number.isFinite).sort((a,b)=>a-b);
   const bodyFont=fontSizes.length?fontSizes[Math.floor(fontSizes.length/2)]:10;
   const pageLines=grouped.map(row=>{
    row.items.sort((a,b)=>a.x-b.x);
    // Large initial capitals are often positioned on the following visual line.
    // Keep them out of that line and attach them to the preceding text fragment.
    const dropcap=row.items.find(item=>{
     const value=String(item.text||'').trim();
     return /^[A-Z]$/.test(value)&&item.font>=bodyFont*1.65;
    });
    const items=row.items.filter(item=>item!==dropcap);
    let text='',previous=null;
    for(const item of items){
     const value=item.text.replace(/\\s+/g,' ').trim();if(!value)continue;
     if(previous){
      const gap=item.x-(previous.x+previous.width),font=Math.max(1,Math.min(item.font,previous.font));
      const threshold=Math.max(.15,Math.min(1.25,font*.075));
      const lexical=/[A-Za-z0-9À-ÖØ-öø-ÿ]$/.test(text)&&/^[A-Za-z0-9À-ÖØ-öø-ÿ]/.test(value);
      if(!/\\s$/.test(text)&&!/^\\s/.test(item.text)&&!/-$/.test(text)&&(gap>threshold||(lexical&&gap>=-font*.12)))text+=' ';
     }
     text+=value;previous=item;
    }
    return {text:text.trim(),x:items[0]?.x??row.items[0]?.x??0,font:items[0]?.font??row.font,y:row.y,dropcap:dropcap?String(dropcap.text).trim():'',dropcapX:dropcap?.x??null};
   }).filter(row=>row.text||row.dropcap);
   for(let i=1;i<pageLines.length;i++){
    const current=pageLines[i],previous=pageLines[i-1];
    if(current.dropcap&&previous.text&&previous.x>current.dropcapX+5&&Math.abs(previous.y-current.y)<=Math.max(18,current.font*1.5)){
     previous.text=current.dropcap+previous.text;
     current.dropcap='';
    }
   }
   for(let i=pageLines.length-1;i>=0;i--)if(!pageLines[i].text)pageLines.splice(i,1);
   if(pageLines.length){
    const gaps=[];for(let i=1;i<grouped.length;i++){const gap=grouped[i-1].y-grouped[i].y;if(gap>0)gaps.push(gap);}
    const sorted=[...gaps].sort((a,b)=>a-b),typical=sorted.length?sorted[Math.floor(sorted.length/2)]:0;
    const lefts=pageLines.map(line=>line.x).sort((a,b)=>a-b),left=lefts[Math.floor((lefts.length-1)*.2)]??0;
    for(let i=1;i<pageLines.length;i++){
     const gap=grouped[i-1].y-grouped[i].y,cur=pageLines[i],prev=pageLines[i-1];
     const paragraphGap=typical>0&&gap>Math.max(typical*1.55,typical+3);
     const indented=cur.x-left>Math.max(8,cur.font*1.15)&&/[.!?…][”’"')\\]]?$/.test(prev.text);
     if(paragraphGap||indented)paragraphRawStarts.push({page:pageNo,line:i});
    }
   }
   pages.push(pageLines);page.cleanup();
  }
  if(!pages.some(page=>page.length))throw Error('PDF tidak mengandung teks yang bisa diekstrak. Jika PDF berupa hasil scan gambar, OCR diperlukan dan belum tersedia.');
  let raw='',rawBreaks=[],paragraphOffsets=[];
  for(let p=0;p<pages.length;p++)for(let i=0;i<pages[p].length;i++){
   if(raw)raw+=' ';
   if(paragraphRawStarts.some(x=>x.page===p+1&&x.line===i))paragraphOffsets.push(raw.length);
   raw+=pages[p][i].text;rawBreaks.push(raw.length);
  }
  const mapped=normMap(raw),toNorm=rawPos=>{
   let lo=0,hi=mapped.offsets.length;while(lo<hi){const mid=(lo+hi)>>1;if(mapped.offsets[mid]<rawPos)lo=mid+1;else hi=mid;}return lo;
  };
  return {norm:mapped.norm,breaks:rawBreaks.slice(0,-1).map(toNorm),paragraphStarts:paragraphOffsets.map(toNorm).filter(x=>x>0&&x<mapped.norm.length)};
 }finally{try{await loadingTask.destroy();}catch(_){}}
}
function textNodes(el){
 const nodes=[];let offset=0;
 const add=(node,kind)=>{const value=node[kind]||'';if(value){nodes.push({node,kind,start:offset,value});offset+=value.length;}};
 const walk=node=>{add(node,'text');for(const child of node.childNodes){if(child.nodeType===1)walk(child);add(child,'tail');}};
 // DOM does not have lxml-style tail; record text nodes in document order instead.
 const walkDom=node=>{for(const child of node.childNodes){if(child.nodeType===3){const value=child.nodeValue||'';if(value){nodes.push({node:child,kind:'data',start:offset,value});offset+=value.length;}}else if(child.nodeType===1)walkDom(child);}};
 walkDom(el);return {text:nodes.map(n=>n.value).join(''),nodes};
}
function insertBreaks(el,positions){
 for(const pos of [...new Set(positions)].sort((a,b)=>b-a)){
  const {nodes}=textNodes(el);
  const entry=[...nodes].reverse().find(n=>n.start<=pos&&pos<=n.start+n.value.length);
  if(!entry)continue;
  const cut=pos-entry.start,value=entry.node.nodeValue||'';
  if(cut<=0||cut>=value.length)continue;
  const left=value.slice(0,cut),right=value.slice(cut);
  entry.node.nodeValue=left;
  const br=el.ownerDocument.createElementNS(el.namespaceURI||'http://www.w3.org/1999/xhtml','br');
  const tail=el.ownerDocument.createTextNode(right);
  entry.node.parentNode.insertBefore(br,entry.node.nextSibling);
  br.parentNode.insertBefore(tail,br.nextSibling);
 }
}
function splitParagraphAtOffsets(el,positions){
 let splitCount=0;
 for(const pos of [...new Set(positions||[])].sort((a,b)=>b-a)){
  const mapped=textNodes(el),entry=mapped.nodes.find(n=>n.start<pos&&pos<n.start+n.value.length);
  if(!entry||!el.parentNode)continue;
  const range=el.ownerDocument.createRange();
  range.setStart(entry.node,pos-entry.start);
  range.setEnd(el,el.childNodes.length);
  const tail=range.extractContents();
  if(!tail.textContent.trim())continue;
  const next=el.cloneNode(false);
  next.removeAttribute('id');
  next.appendChild(tail);
  el.parentNode.insertBefore(next,el.nextSibling);
  splitCount++;
 }
 return splitCount;
}
async function analyze(){
 const pdfFile=$('#pdf').files[0],epubFile=$('#epub').files[0],wanted=parseClasses($('#classes').value);
 if(!pdfFile||!epubFile)throw Error('Pilih PDF dan EPUB terlebih dahulu.');
 if(!wanted.length)throw Error('Isi minimal satu class paragraf, misalnya calibre5.');
 const pdf=await loadPdfLines(pdfFile),zip=await JSZip.loadAsync(epubFile);
 const container=zip.file('META-INF/container.xml');if(!container)throw Error('EPUB tidak memiliki META-INF/container.xml.');
 const cdoc=new DOMParser().parseFromString(await container.async('string'),'application/xml');
 if(cdoc.querySelector('parsererror'))throw Error('container.xml tidak valid.');
 const opfPath=cdoc.getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');
 if(!opfPath||!zip.file(opfPath))throw Error('File OPF tidak ditemukan.');
 const opf=new DOMParser().parseFromString(await zip.file(opfPath).async('string'),'application/xml');
 if(opf.querySelector('parsererror'))throw Error('File OPF tidak valid.');
 const base=opfPath.includes('/')?opfPath.slice(0,opfPath.lastIndexOf('/')+1):'';
 const manifest={};
 [...opf.getElementsByTagNameNS('*','item')].forEach(x=>manifest[x.getAttribute('id')]=x.getAttribute('href'));
 const spine=[];
 [...opf.getElementsByTagNameNS('*','itemref')].forEach(x=>{
   const href=manifest[x.getAttribute('idref')];if(!href)return;
   const decoded=decodeURIComponent(href.split('#')[0]);
   const parts=(base+decoded).split('/'),clean=[];
   for(const part of parts){if(part==='..')clean.pop();else if(part!=='.'&&part!=='')clean.push(part);}
   spine.push(clean.join('/'));
 });
 const reports=[];let cursor=0,matched=0,totalBreaks=0;
 for(const name of [...new Set(spine)]){
   if(!/\.(xhtml|html|htm)$/i.test(name)||!zip.file(name))continue;
   const raw=await zip.file(name).async('string');
   const doc=new DOMParser().parseFromString(raw,'application/xhtml+xml');
   if(doc.querySelector('parsererror'))continue;
   let paragraphIndex=0;
   for(const p of [...doc.getElementsByTagNameNS('*','p')]){
     if(!classMatch(p,wanted))continue;
     const thisIndex=paragraphIndex++;
     const mapped=textNodes(p),nm=normMap(mapped.text);
     if(nm.norm.length<12)continue;
     let at=pdf.norm.indexOf(nm.norm,cursor);
     if(at<0)at=pdf.norm.indexOf(nm.norm,Math.max(0,cursor-2500));
     if(at<0)continue;
     const end=at+nm.norm.length;
     const rel=pdf.breaks.filter(b=>at<b&&b<end);
     const positions=rel.map(x=>nm.offsets[x-at]).filter(x=>Number.isInteger(x)&&x>0&&x<mapped.text.length&&/[a-z0-9]/i.test(mapped.text[x]));
     const paragraphRel=(pdf.paragraphStarts||[]).filter(b=>at<b&&b<end);
     const paragraphPositions=paragraphRel.map(x=>nm.offsets[x-at]).filter(x=>Number.isInteger(x)&&x>0&&x<mapped.text.length&&/[a-z0-9]/i.test(mapped.text[x]));
     if(positions.length||paragraphPositions.length){reports.push({document:name,index:thisIndex,positions:[...new Set(positions)],paragraphPositions:[...new Set(paragraphPositions)]});matched++;totalBreaks+=new Set(positions).size;}
     cursor=end;
   }
 }
 return {zip,epubFile,reports,matched,totalBreaks,classes:wanted};
}
$('#analyzePoetry').onclick=async()=>{
 $('#analyzePoetry').disabled=true;
 $('#poetryStatus').textContent='Reading PDF and analyzing EPUB locally...';
 $('#poetryStats').textContent='';
 $('#poetrySamples').textContent='';
 $('#restorePoetry').disabled=true;
 try{
  report=await analyze();
  const splitCount=report.reports.reduce((sum,r)=>sum+(r.paragraphPositions||[]).length,0);
  $('#poetryStats').textContent=`Matched paragraphs: ${report.matched} · Available PDF line breaks: ${report.totalBreaks} (optional) · Paragraph split proposals: ${splitCount} · Class filter: ${report.classes.join(', ')}`;
  $('#poetrySamples').innerHTML=report.reports.slice(0,30).map(r=>`<div class="metric" style="margin:7px 0"><b>${esc(r.document)}</b><small>${r.positions.length} line breaks · ${(r.paragraphPositions||[]).length} paragraph split(s)</small></div>`).join('')||'<p class="hint">No matching paragraphs found. Check the PDF/EPUB pair and paragraph class.</p>';
  $('#restorePoetry').disabled=!report.reports.length;
  $('#poetryStatus').textContent=report.reports.length?'Review the match count, then create a new EPUB.':'No changes will be made.';
 }catch(e){
  report=null;toast('Analysis failed: '+e.message);$('#poetryStatus').textContent=e.message;console.error(e);
 }finally{$('#analyzePoetry').disabled=false;}
};
$('#restorePoetry').onclick=async()=>{
 try{
   if(!report||!report.reports.length)throw Error('Analyze the files first.');
   const byDoc=new Map();report.reports.forEach(r=>{if(!byDoc.has(r.document))byDoc.set(r.document,[]);byDoc.get(r.document).push(r);});
   const output=new JSZip();
   const mime=report.zip.file('mimetype');if(!mime)throw Error('EPUB missing mimetype entry.');
   output.file('mimetype',await mime.async('uint8array'),{compression:'STORE',createFolders:false});
   for(const name of Object.keys(report.zip.files)){
     if(name==='mimetype'||report.zip.files[name].dir)continue;
     let data=await report.zip.file(name).async('uint8array');
     if(byDoc.has(name)){
       const raw=new TextDecoder('utf-8').decode(data),doc=new DOMParser().parseFromString(raw,'application/xhtml+xml');
       if(doc.querySelector('parsererror'))throw Error('Cannot safely parse '+name);
       const paragraphs=[...doc.getElementsByTagNameNS('*','p')].filter(p=>classMatch(p,report.classes));
       for(const r of byDoc.get(name)){const p=paragraphs[r.index];if(!p)throw Error('Paragraph index changed; analyze again.');if($('#restorePoetryLineBreaks').checked)insertBreaks(p,r.positions);splitParagraphAtOffsets(p,r.paragraphPositions||[]);}
       data=new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(doc));
     }
     output.file(name,data,{createFolders:false,compression:'DEFLATE'});
   }
   const blob=await output.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:6}});
   download(blob,report.epubFile.name.replace(/\.epub$/i,'')+'_poetry_restored.epub');
   $('#poetryStatus').textContent=`Created a new EPUB with ${report.matched} matched paragraphs and ${report.totalBreaks} inserted line breaks. Original files unchanged.`;
   toast('Corrected EPUB exported.');
 }catch(e){toast('Export failed: '+e.message);$('#poetryStatus').textContent=e.message;console.error(e);}
};
};
render.footnotes=()=>{content.innerHTML=`<section class="panel"><h2>Footnote Manager</h2><p class="hint">Detect numbered footnote paragraphs using the legacy MediaForge rules. Select candidates and export a new EPUB. The original is never overwritten.</p><label class="field"><span>EPUB file</span><input class="input" type="file" id="book" accept=".epub,application/epub+zip"></label><div class="grid"><label class="field"><span>Detection mode</span><select class="input" id="fnmode"><option value="auto">Automatic class detection</option><option value="manual">Manual class filter</option></select></label><label class="field"><span>Paragraph class (manual)</span><input class="input" id="fnpclass" placeholder="e.g. calibre12" disabled></label><label class="field"><span>Number span class (optional)</span><input class="input" id="fnnclass" placeholder="e.g. calibre15"></label></div><div class="row"><button class="btn primary" id="scan">Scan EPUB locally</button><span class="hint" id="scanstatus"></span></div><div id="groups" style="margin-top:16px"></div><div id="candidates" style="margin-top:12px"></div><div class="row" style="margin-top:14px"><button class="btn" id="selectall" disabled>Select all</button><button class="btn" id="clearall" disabled>Clear selection</button><button class="btn primary" id="exportfn" disabled>Export selected footnotes</button><button class="btn" id="fndiag">Download local diagnostics</button></div><p class="hint" id="fnresult"></p></section>`;
let archive=null, rows=[], fnDiagnostics=[];
const localName=e=>(e.localName||e.nodeName.split(':').pop()).toLowerCase();
const classes=e=>(e.getAttribute('class')||'').split(/\s+/).filter(Boolean);
const parserIssue=doc=>{
 const text=String(doc?.querySelector('parsererror')?.textContent||'').replace(/\s+/g,' ').trim();
 const m=text.match(/line\s+(\d+)\s+at\s+column\s+(\d+)/i)||text.match(/(?:line|at)\s*(\d+)\s*(?:,|:)\s*(?:column|col)?\s*(\d+)/i)||text.match(/(\d+):(\d+)/);
 return {line:m?Number(m[1]):null,column:m?Number(m[2]):null,message:text?'XML parser rejected document (details omitted to protect book text).':'XML parser rejected document.'};
};
const copyAsXmlNode=(source,targetDoc)=>{
 if(source.nodeType===Node.TEXT_NODE)return targetDoc.createTextNode(source.nodeValue||'');
 if(source.nodeType===Node.CDATA_SECTION_NODE)return targetDoc.createTextNode(source.nodeValue||'');
 if(source.nodeType===Node.COMMENT_NODE)return targetDoc.createComment(source.nodeValue||'');
 if(source.nodeType!==Node.ELEMENT_NODE)return null;
 const ns=source.namespaceURI||'http://www.w3.org/1999/xhtml';
 const name=source.localName||source.nodeName.toLowerCase();
 const el=targetDoc.createElementNS(ns,name);
 for(const a of [...source.attributes]){
   if(a.name.toLowerCase()==='xmlns'||a.name.toLowerCase().startsWith('xmlns:'))continue;
   let ans=a.namespaceURI;
   if(!ans&&a.name.startsWith('xlink:'))ans='http://www.w3.org/1999/xlink';
   if(!ans&&a.name.startsWith('xml:'))ans='http://www.w3.org/XML/1998/namespace';
   try{if(ans)el.setAttributeNS(ans,a.name,a.value);else el.setAttribute(a.name,a.value);}catch(_){}
 }
 for(const child of [...source.childNodes]){const copied=copyAsXmlNode(child,targetDoc);if(copied)el.appendChild(copied);}
 return el;
};
const htmlDocumentToXhtml=htmlDoc=>{
 const target=document.implementation.createDocument(null,null);
 const root=copyAsXmlNode(htmlDoc.documentElement,target);
 if(!root)throw Error('Could not rebuild XHTML document tree.');
 target.appendChild(root);
 return target;
};

const escId=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
$('#fnmode').onchange=()=>{$('#fnpclass').disabled=$('#fnmode').value==='auto';};
$('#scan').onclick=async()=>{const f=$('#book').files[0];if(!f)return toast('Choose an EPUB first.');try{
 archive=await JSZip.loadAsync(f);fnDiagnostics=[];const all=Object.keys(archive.files).filter(n=>/\.(xhtml|html|htm)$/i.test(n));let spine=[];
 try{const cdoc=new DOMParser().parseFromString(await archive.file('META-INF/container.xml').async('string'),'application/xml');const opfPath=cdoc.getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');if(opfPath&&archive.file(opfPath)){const opf=new DOMParser().parseFromString(await archive.file(opfPath).async('string'),'application/xml');const base=opfPath.includes('/')?opfPath.slice(0,opfPath.lastIndexOf('/')+1):'';const manifest={};[...opf.getElementsByTagNameNS('*','item')].forEach(x=>manifest[x.getAttribute('id')]=decodeURIComponent(x.getAttribute('href')));[...opf.getElementsByTagNameNS('*','itemref')].forEach(x=>{const href=manifest[x.getAttribute('idref')];if(href)spine.push((base+href).replace(/\\/g,'/').replace(/\/\.\//g,'/'));});}}catch(e){console.warn('Could not read EPUB spine; scanning XHTML files alphabetically.',e);}
 const docs=[...new Set([...spine.filter(n=>archive.file(n)),...all])];rows=[];const mode=$('#fnmode').value,pc=$('#fnpclass').value.trim().replace(/^\./,''),nc=$('#fnnclass').value.trim().replace(/^\./,'');if(mode==='manual'&&!pc)throw Error('Enter a paragraph class for Manual Class mode.');
 let xmlFallbackFiles=0,parseErrorFiles=0;
 for(const name of docs){
   const raw=await archive.file(name).async('string');
   let doc=new DOMParser().parseFromString(raw,'application/xhtml+xml');
   let paragraphs=[...doc.getElementsByTagNameNS('*','p')];
   if(doc.querySelector('parsererror')){
     const issue=parserIssue(doc);
     fnDiagnostics.push({stage:'scan-xml-parse',file:name,line:issue.line,column:issue.column,message:issue.message});
     parseErrorFiles++;
     // Some legacy EPUB XHTML files contain HTML entities or minor XML
     // irregularities. Keep scanning candidates with the HTML parser rather
     // than silently discarding the entire document.
     doc=new DOMParser().parseFromString(raw,'text/html');
     paragraphs=[...doc.querySelectorAll('p')];
     xmlFallbackFiles++;
   }
   let pi=0;
   for(const p of paragraphs){
     pi++;
     const pcls=classes(p);
     if(mode==='manual'&&!pcls.includes(pc))continue;
     if(!(p.textContent||'').trim())continue;
     let first=p.firstChild;
     while(first&&(first.nodeType===3||first.nodeType===8)&&!String(first.textContent||'').trim())first=first.nextSibling;
     if(!first||first.nodeType!==1||localName(first)!=='span')continue;
     const ncls=classes(first);
     if(nc&&!ncls.includes(nc))continue;
     const numtxt=String(first.textContent||'').replace(/[\u00a0\u2007\u202f\u200b\ufeff]/g,' ').replace(/[\u200e\u200f\u202a-\u202e]/g,'').trim();
     if(!/^\d{1,5}\s*[.)]?$/.test(numtxt))continue;
     const number=parseInt(numtxt.match(/^\d+/)[0],10);
     const full=(p.textContent||'').replace(/[\s\u00a0]+/g,' ').trim();
     rows.push({id:name+'::'+pi,document:name,index:pi,number,pclass:pcls[0]||'',nclass:ncls[0]||'',pclasses:pcls,nclasses:ncls,preview:full.length>180?full.slice(0,180).trimEnd()+'…':full,selected:false});
   }
 }
 const grouped=new Map();rows.forEach(r=>{const k=r.pclass+'|'+r.nclass;if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r);});const groups=[...grouped.entries()].sort((a,b)=>b[1].length-a[1].length);
 $('#groups').innerHTML=`<h3>${docs.length} XHTML files scanned · ${rows.length} candidate(s)</h3>`+(groups.length?groups.map(([k,a])=>{const nums=[...new Set(a.map(x=>x.number))].sort((x,y)=>x-y),seq=nums.length>=2&&nums.every((v,i)=>i===0||v===nums[i-1]+1),confidence=a.length>=3&&seq?'High':a.length>=2?'Medium':'Low';return `<div class="metric" style="margin:8px 0"><b style="font-size:14px">${escId(k.replace('|',' / ')||'(no class)')}</b><small>${a.length} notes · ${escId(a.map(x=>x.number).join(', '))} · confidence ${confidence}</small></div>`}).join(''):'<p class="hint">No numbered footnote candidates found.</p>');
 $('#candidates').innerHTML=rows.slice(0,1000).map((r,i)=>`<label class="check" style="align-items:flex-start;border-bottom:1px solid var(--line);padding:9px 0"><input type="checkbox" data-fn="${i}"><span><b>#${r.number}</b> <small class="muted">${escId(r.document)} · ${escId(r.pclass)} / ${escId(r.nclass)}</small><br>${escId(r.preview)}</span></label>`).join('')+(rows.length>1000?'<p class="hint">Showing first 1,000 candidates.</p>':'');
 ['selectall','clearall','exportfn'].forEach(id=>$('#'+id).disabled=!rows.length);$('#scanstatus').textContent='Scan complete';$('#fnresult').textContent=`Source EPUB unchanged. ${parseErrorFiles?`${parseErrorFiles} XHTML file(s) had XML parse errors; ${xmlFallbackFiles} were scanned using HTML fallback.`:'All XHTML files parsed as XML.'}`;
 }catch(e){toast('Scan failed: '+e.message);console.error(e)}};
 $('#candidates').onchange=e=>{const i=Number(e.target.dataset.fn);if(Number.isInteger(i)&&rows[i])rows[i].selected=e.target.checked;};
 $('#selectall').onclick=()=>{rows.forEach(r=>r.selected=true);$('#candidates').querySelectorAll('input').forEach(x=>x.checked=true);};
 $('#clearall').onclick=()=>{rows.forEach(r=>r.selected=false);$('#candidates').querySelectorAll('input').forEach(x=>x.checked=false);};
 $('#fndiag').onclick=()=>{
 const report={
   title:'MediaForge Footnote Manager local diagnostics',
   generatedAt:new Date().toISOString(),
   privacy:'This report contains technical metadata only. It does not include EPUB text, HTML snippets, images, or file contents.',
   scannedXhtmlFiles:archive?Object.keys(archive.files).filter(n=>/\.(xhtml|html|htm)$/i.test(n)&&!archive.files[n].dir).length:0,
   detectedCandidates:rows.length,
   events:fnDiagnostics
 };
 const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='mediaforge-footnote-diagnostics.json';a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('#exportfn').onclick=async()=>{try{const selected=rows.filter(r=>r.selected);if(!selected.length)throw Error('Select at least one footnote candidate.');const byDoc=new Map();selected.forEach(r=>{if(!byDoc.has(r.document))byDoc.set(r.document,[]);byDoc.get(r.document).push(r);});
 for(const [name,items] of byDoc){
   const raw=await archive.file(name).async('string');
   if(raw.includes('MEDIAFORGE_FOOTNOTES_START'))throw Error(name+' already contains a MediaForge footnotes section. Start from the original EPUB.');
   let doc=new DOMParser().parseFromString(raw,'application/xhtml+xml');
   let htmlFallback=false,sourceIssue=null;
   if(doc.querySelector('parsererror')){
     sourceIssue=parserIssue(doc);
     doc=new DOMParser().parseFromString(raw,'text/html');
     htmlFallback=true;
   }
   if(htmlFallback)doc=htmlDocumentToXhtml(doc);
   const ps=[...doc.getElementsByTagNameNS('*','p')];
   const moved=[];
   for(const r of items){
     const p=ps[r.index-1];
     if(!p)throw Error('Selected paragraph no longer matches in '+name+'. Scan the book again.');
     moved.push(doc.importNode(p,true));
     p.parentNode.removeChild(p);
   }
   const body=doc.getElementsByTagNameNS('*','body')[0];
   if(!body)throw Error('Missing body in '+name);
   const ns='http://www.w3.org/1999/xhtml';
   const div=doc.createElementNS(ns,'div');div.setAttribute('class','mf-footnotes');
   const h=doc.createElementNS(ns,'h2');h.textContent='Catatan Kaki';div.appendChild(h);
   moved.forEach(p=>div.appendChild(p));
   body.appendChild(doc.createComment(' MEDIAFORGE_FOOTNOTES_START '));
   body.appendChild(div);
   body.appendChild(doc.createComment(' MEDIAFORGE_FOOTNOTES_END '));
   const serialized='<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(doc.documentElement);
   const check=new DOMParser().parseFromString(serialized,'application/xhtml+xml');
   if(check.querySelector('parsererror')){
     const issue=parserIssue(check);
     fnDiagnostics.push({stage:'export-serialization',file:name,line:issue.line,column:issue.column,message:issue.message,sourceUsedHtmlFallback:htmlFallback});
     throw Error('XHTML conversion validation failed for '+name+' (line '+(issue.line||'?')+', column '+(issue.column||'?')+'). Download local diagnostics for technical details.');
   }
   if(htmlFallback)fnDiagnostics.push({stage:'export-html-to-xhtml-conversion',file:name,line:sourceIssue?.line??null,column:sourceIssue?.column??null,message:'Converted legacy HTML-parsed document tree into namespace-aware XHTML.'});
   archive.file(name,serialized);
 }
 const mimeEntry=archive.file('mimetype');if(!mimeEntry)throw Error('EPUB is missing the required mimetype entry.');const mimeText=await mimeEntry.async('string');const outputZip=new JSZip();outputZip.file('mimetype',mimeText,{compression:'STORE',createFolders:false});for(const name of Object.keys(archive.files)){if(name==='mimetype'||archive.files[name].dir)continue;const data=await archive.file(name).async('uint8array');outputZip.file(name,data,{createFolders:false,compression:'DEFLATE'});}const blob=await outputZip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:6}});download(blob,$('#book').files[0].name.replace(/\.epub$/i,'')+'_footnotes.epub');$('#fnresult').textContent=`Exported ${selected.length} footnote(s) into a new EPUB. Original file unchanged.`;toast('New EPUB exported.');}catch(e){toast('Export failed: '+e.message);console.error(e)}};
};

// Official EPUBCheck 5.3.0 bridge. EPUB bytes are sent only to loopback localhost.
const tutorialSlides=[
 {id:'start',tab:'Mulai',kicker:'GETTING STARTED',title:'Selamat datang di MediaForge',intro:'MediaForge adalah toolkit lokal untuk membantu pekerjaan EPUB dan gambar. Tutorial ini mengenalkan alur dasar sebelum mulai bekerja.',steps:[['Pilih fitur','Gunakan menu di sisi kiri atau kartu fitur di Dashboard.'],['Ikuti alur dari atas ke bawah','Setiap fitur menyediakan input, tombol proses, hasil, lalu ekspor atau unduh jika tersedia.'],['Gunakan salinan kerja','Simpan file asli sebagai cadangan. MediaForge membuat file hasil baru untuk fitur yang mengekspor dokumen.']],note:'Pemrosesan dokumen berlangsung di browser pada perangkat ini. Jangan menutup tab saat proses sedang berjalan.'},
 {id:'regex',tab:'Smart Regex',kicker:'HTML CLEANUP',title:'Smart Regex',intro:'Buat pola Find Regex dari contoh HTML, lalu lihat hasil penggantian sebelum menerapkannya ke sumber yang sedang diedit.',steps:[['Tempel contoh HTML','Masukkan satu atau beberapa potongan HTML pada kolom HTML examples / Source HTML. Jika memungkinkan, sertakan beberapa variasi yang ingin ditangani.'],['Generate Regex','Klik Analyze HTML & Generate Regex. Periksa pola, skor heuristik, kategori, dan catatan yang muncul.'],['Atur penggantian','Isi Replace with. Kosongkan jika bagian yang cocok memang ingin dihapus. Find Regex juga bisa diedit manual.'],['Preview hasil','Atur Global atau Case insensitive bila diperlukan, lalu klik Preview replacement. Periksa jumlah match dan isi Result.'],['Salin pola atau hasil','Gunakan Copy Find untuk pola, Copy Replace untuk penggantian, atau Copy result untuk hasil preview. Sumber asli tidak diubah.']],note:'Jangan langsung memakai pola ke seluruh buku tanpa memeriksa preview. Skor analyzer adalah perkiraan heuristik, bukan jaminan pola sudah benar.'},
 {id:'poetry',tab:'Poetry',kicker:'RESTORE LINE BREAKS',title:'Poetry Line Restorer',intro:'Bandingkan PDF sumber dengan EPUB hasil konversi untuk memulihkan pemisah baris puisi pada paragraf yang dipilih.',steps:[['Pilih PDF sumber','Pada kolom Original PDF, pilih PDF asli yang memiliki tata letak baris puisi yang benar.'],['Pilih EPUB hasil konversi','Pada kolom Converted EPUB, pilih EPUB yang ingin diperbaiki. Pastikan PDF dan EPUB berasal dari buku yang sama.'],['Isi class paragraf','Masukkan class paragraf yang ingin diproses, misalnya calibre5 atau calibre23. Pisahkan beberapa class dengan koma atau spasi. Kolom ini wajib diisi.'],['Analisis kecocokan','Klik Analyze alignment. Periksa jumlah paragraf yang cocok dan perkiraan jumlah line break.'],['Buat EPUB baru','Jika hasil analisis masuk akal, klik Create corrected EPUB. File baru akan diunduh dengan akhiran _poetry_restored.epub.']],note:'PDF hasil scan gambar belum didukung karena fitur ini membutuhkan teks PDF yang bisa diekstrak. Periksa hasil di e-reader; file asli tidak ditimpa.'},
 {id:'cmyk',tab:'CMYK to RGB',kicker:'IMAGE CONVERSION',title:'CMYK to RGB',intro:'Normalisasi gambar terpilih menjadi PNG sRGB untuk penggunaan layar.',steps:[['Pilih gambar','Klik pemilih file dan pilih satu atau beberapa gambar.'],['Generate preview','Klik Generate preview untuk memproses gambar di browser.'],['Bandingkan hasil','Periksa tampilan Original dan Result, termasuk dimensi gambar. Jika ada file gagal diproses, pesan kegagalannya akan ditampilkan.'],['Unduh PNG','Klik Download result pada kartu gambar yang ingin disimpan. Nama file akan diberi akhiran _rgb.png.']],note:'Ini konversi berbasis canvas browser, bukan mesin proofing ICC profesional. Penanganan profil warna dapat berbeda antar-browser; selalu cek warna hasil.'},
 {id:'rotate',tab:'Image Rotator',kicker:'IMAGE ROTATION',title:'Image Rotator',intro:'Putar satu atau banyak gambar tanpa menimpa file sumber.',steps:[['Pilih gambar','Pilih satu atau beberapa file gambar pada pemilih file.'],['Tentukan sudut','Isi Angle (degrees), misalnya 90, 180, atau -90.'],['Pilih latar sudut','Pilih Transparent, White, atau Black untuk area kosong yang muncul di sudut setelah rotasi.'],['Generate preview','Klik Generate preview dan bandingkan gambar Original dengan Result.'],['Unduh hasil','Klik Download result pada setiap kartu. Hasil disimpan sebagai PNG dengan akhiran _rotated.png.']],note:'Jika pilihan file diubah, buat preview lagi. File asli tetap tidak disentuh.'},
 {id:'footnotes',tab:'Footnote Manager',kicker:'EPUB FOOTNOTES',title:'Footnote Manager',intro:'Pindai kandidat catatan kaki bernomor, pilih paragraf yang benar, lalu ekspor EPUB baru.',steps:[['Pilih EPUB','Masukkan file EPUB yang ingin diperiksa.'],['Pilih Detection mode','Automatic class detection untuk deteksi otomatis, atau Manual class filter untuk membatasi pencarian pada class paragraf tertentu.'],['Atur class bila perlu','Pada mode manual, isi Paragraph class. Number span class bersifat opsional untuk menyaring class pada span nomor.'],['Pindai EPUB','Klik Scan EPUB locally. Tinjau jumlah kandidat, grup class, nomor, dan cuplikan isi.'],['Pilih kandidat','Centang catatan kaki yang ingin dipindahkan. Gunakan Select all atau Clear selection bila membantu.'],['Ekspor','Klik Export selected footnotes. Aplikasi mengunduh EPUB baru dengan akhiran _footnotes.epub.']],note:'Periksa kandidat satu per satu sebelum ekspor. Deteksi otomatis tetap perlu ditinjau karena nomor di dalam isi buku bisa keliru terbaca sebagai catatan kaki.'},
 {id:'toc',tab:'TOC Manager',kicker:'TABLE OF CONTENTS',title:'TOC Manager',intro:'Periksa, edit, susun ulang, atau bangun ulang navigasi/daftar isi EPUB.',steps:[['Pilih EPUB','Masukkan file EPUB lalu klik Load EPUB & inspect TOC.'],['Periksa Navigation entries','Aplikasi menampilkan judul dan href tiap entri. Ubah teks judul atau alamat href langsung pada kolomnya.'],['Susun daftar isi','Gunakan tombol panah untuk memindahkan entri, tombol × untuk menghapus, atau Add entry untuk menambah entri.'],['Bangun dari heading','Klik Build from headings untuk membuat daftar isi dari heading H1, H2, dan H3 pada dokumen spine.'],['Ekspor hasil','Periksa semua judul dan tautan, lalu klik Export edited EPUB. Hasil baru diunduh dengan akhiran _toc-edited.epub.'],['Validasi','Buka hasil di e-reader dan jalankan EPUBCheck sebelum dipakai untuk produksi.']],note:'Jangan ekspor sebelum memeriksa href setiap entri. Tombol Reload original TOC memuat ulang daftar isi dari file EPUB yang dipilih.'},
 {id:'epubqc',tab:'EPUB QC',kicker:'OFFICIAL EPUB VALIDATION',title:'EPUB QC Checker',intro:'Jalankan pemeriksaan dengan mesin resmi EPUBCheck 5.3.0 melalui aplikasi pendamping lokal di Windows.',steps:[['Jalankan EPUB QC Engine','Buka aplikasi MediaForge EPUB QC Engine di komputer. Status di halaman ini harus menunjukkan TERHUBUNG.'],['Pilih atau seret EPUB','Pilih satu atau beberapa EPUB melalui Choose File atau drag-and-drop.'],['Jalankan pemeriksaan','Klik Periksa EPUB dengan EPUBCheck. Hasil resmi menampilkan status, kode pesan, lokasi, baris, dan kolom.'],['Simpan atau salin laporan','Gunakan Copy report untuk menyalin temuan. File EPUB tidak diunggah ke server.']],note:'Fitur ini memerlukan aplikasi pendamping Windows dan Java Runtime yang disertakan dalam paket engine. Jika status belum terhubung, jalankan engine lalu klik Check engine.'},
 {id:'privacy',tab:'Privasi',kicker:'LOCAL-FIRST WORKFLOW',title:'File tetap di perangkat',intro:'MediaForge Web/PWA memproses file melalui browser. File EPUB, PDF, dan gambar tidak diunggah ke server untuk diproses.',steps:[['Gunakan perangkat sendiri','Pilih file langsung dari perangkat. Pemrosesan berlangsung di browser.'],['Simpan hasil unduhan','Hasil ekspor adalah file baru. Beri nama dan simpan di folder kerja yang sesuai.'],['Validasi sebelum produksi','Periksa EPUB hasil di aplikasi pembaca dan periksa hasil EPUB di aplikasi pembaca sebelum digunakan.'],['Buka tutorial kapan saja','Klik tombol Tutorial di bagian atas aplikasi untuk membuka panduan ini lagi.']],note:'Status selesai tutorial disimpan di localStorage browser ini. Jika data situs/browser dihapus atau memakai browser/perangkat lain, aplikasi bisa menganggapnya sebagai kunjungan pertama.'}
].filter(slide=>!['rotate','toc','epubqc'].includes(slide.id));
let tutorialIndex=0;
const tutorialModal=document.querySelector('#tutorialModal');
function finishTutorial(){try{localStorage.setItem('mediaforge_tutorial_seen_v1','yes');}catch(e){} tutorialModal.hidden=true;}
function renderTutorial(){
 const slide=tutorialSlides[tutorialIndex];
 document.querySelector('#tutorialTitle').textContent=slide.title;
 document.querySelector('#tutorialCount').textContent=`${tutorialIndex+1} / ${tutorialSlides.length}`;
 document.querySelector('#tutorialProgress').style.width=`${(tutorialIndex+1)/tutorialSlides.length*100}%`;
 document.querySelector('#tutorialBody').innerHTML=`<div class="tutorial-kicker">${slide.kicker}</div><h3>${slide.title}</h3><p>${slide.intro}</p><ol class="tutorial-steps">${slide.steps.map(x=>`<li class="tutorial-step"><div><b>${x[0]}</b><span>${x[1]}</span></div></li>`).join('')}</ol><div class="tutorial-note">${slide.note}</div>`;
 document.querySelector('#tutorialTabs').innerHTML=tutorialSlides.map((x,i)=>`<button class="tutorial-tab ${i===tutorialIndex?'active':''}" data-tutorial-index="${i}" aria-current="${i===tutorialIndex?'step':'false'}">${x.tab}</button>`).join('');
 document.querySelectorAll('[data-tutorial-index]').forEach(b=>b.onclick=()=>{tutorialIndex=Number(b.dataset.tutorialIndex);renderTutorial();});
 document.querySelector('#tutorialPrev').disabled=tutorialIndex===0;
 document.querySelector('#tutorialNext').textContent=tutorialIndex===tutorialSlides.length-1?'Selesai':'Lanjut';
 document.querySelector('#tutorialSkip').textContent=tutorialIndex===tutorialSlides.length-1?'Tutup':'Lewati';
}
function openTutorial(){tutorialIndex=0;tutorialModal.hidden=false;renderTutorial();document.querySelector('#tutorialNext').focus();}
document.querySelector('#tutorialOpen').addEventListener('click',openTutorial);
document.querySelector('#tutorialClose').addEventListener('click',finishTutorial);
document.querySelector('#tutorialSkip').addEventListener('click',finishTutorial);
document.querySelector('#tutorialPrev').addEventListener('click',()=>{if(tutorialIndex>0){tutorialIndex--;renderTutorial();}});
document.querySelector('#tutorialNext').addEventListener('click',()=>{if(tutorialIndex<tutorialSlides.length-1){tutorialIndex++;renderTutorial();}else finishTutorial();});
tutorialModal.addEventListener('click',e=>{if(e.target===tutorialModal)finishTutorial();});
try{if(localStorage.getItem('mediaforge_tutorial_seen_v1')!=='yes')setTimeout(openTutorial,500);}catch(e){setTimeout(openTutorial,500);}

let deferred;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;$('#install').hidden=false;});$('#install').onclick=async()=>{if(!deferred)return;deferred.prompt();await deferred.userChoice;deferred=null;$('#install').hidden=true;};

// PWA update lifecycle: version-aware worker URL plus a visible manual check.
let swRegistration=null;
let waitingWorker=null;
let reloadStarted=false;
const updateButton=document.querySelector('#update');

function reloadAfterActivation(){
  if(reloadStarted)return;
  reloadStarted=true;
  window.__mfUpdateReloading=true;
  window.location.reload();
}

function announceUpdate(worker){
  if(!worker)return;
  waitingWorker=worker;
  if(updateButton){
    updateButton.hidden=false;
    updateButton.textContent='Update ready · Reload';
    updateButton.disabled=false;
  }
}

async function checkForAppUpdate(){
  if(!swRegistration || !navigator.onLine)return false;
  try{ await swRegistration.update(); }catch(e){ console.warn('Update check failed',e); }
  const waiting=swRegistration.waiting;
  if(waiting && navigator.serviceWorker.controller){
    announceUpdate(waiting);
    return true;
  }
  return false;
}

async function registerVersionedWorker(){
  const response=await fetch('./version.json',{cache:'no-store'});
  if(!response.ok)throw new Error('Could not read app build metadata.');
  const metadata=await response.json();
  const build=String(metadata.build||metadata.version||'current').replace(/[^a-zA-Z0-9._-]/g,'');
  const scriptUrl='./service-worker.js?build='+encodeURIComponent(build);
  swRegistration=await navigator.serviceWorker.register(scriptUrl,{updateViaCache:'none'});
  if(swRegistration.waiting && navigator.serviceWorker.controller)announceUpdate(swRegistration.waiting);

  swRegistration.addEventListener('updatefound',()=>{
    const installing=swRegistration.installing;
    if(!installing)return;
    installing.addEventListener('statechange',()=>{
      if(installing.state==='installed' && navigator.serviceWorker.controller){
        announceUpdate(swRegistration.waiting||installing);
      }
    });
  });
  await checkForAppUpdate();
  return swRegistration;
}

if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',reloadAfterActivation);
  window.addEventListener('load',async()=>{
    try{
      await registerVersionedWorker();
      window.addEventListener('focus',checkForAppUpdate);
      document.addEventListener('visibilitychange',()=>{
        if(document.visibilityState==='visible')checkForAppUpdate();
      });
      window.addEventListener('online',checkForAppUpdate);
      setInterval(checkForAppUpdate,5*60*1000);
    }catch(e){console.warn('PWA registration/update check failed',e);}
  });
}

if(updateButton){
  updateButton.hidden=false;
  updateButton.textContent='Check update';
  updateButton.addEventListener('click',async()=>{
    if(updateButton.disabled)return;
    updateButton.disabled=true;
    updateButton.textContent='Checking…';
    try{
      if(!swRegistration)swRegistration=await navigator.serviceWorker.getRegistration('./');
      if(!swRegistration)await registerVersionedWorker();
      const found=await checkForAppUpdate();
      const target=(swRegistration&&swRegistration.waiting)||waitingWorker;
      if(!target){
        updateButton.disabled=false;
        updateButton.textContent='Check update';
        toast(found?'Update is being prepared.':'App is already up to date.');
        return;
      }
      updateButton.textContent='Applying update…';
      target.addEventListener('statechange',()=>{
        if(target.state==='activated')reloadAfterActivation();
      });
      target.postMessage('SKIP_WAITING');
      const activationCheck=()=>{
        if(target.state==='activated')reloadAfterActivation();
        else if(!reloadStarted)setTimeout(activationCheck,250);
      };
      setTimeout(activationCheck,250);
    }catch(e){
      console.error('Could not check/apply update',e);
      updateButton.disabled=false;
      updateButton.textContent='Check update';
      toast('Update check failed. Check your connection.');
    }
  });
}


render.pdfcapture=async()=>{
 content.innerHTML=`<section class="panel">
 <div class="panel-head"><div><h2>PDF Table Capture</h2><p>Hanya menangkap tabel bergaris kotak yang memiliki teks selectable. Tabel gambar/scan dan teks biasa dilewati.</p></div></div>
 <label class="field"><span>PDF source</span><input class="input" id="tablePdf" type="file" accept=".pdf,application/pdf"></label>
 <div class="row"><button class="btn primary" id="scanTables">Detect selectable tables</button><button class="btn" id="addManualTable">+ Add manual table</button><span class="hint" id="tableStatus">Pilih PDF untuk mulai mendeteksi.</span></div>
 <div class="warning" style="margin-top:12px">Deteksi memakai garis vektor horizontal/vertikal PDF, termasuk path fill/eoFill, dan teks selectable. Tabel gambar/scan tanpa teks dilewati.</div><p class="hint" id="tableDebug">Debug: belum ada pemindaian.</p>
 </section>
 <section class="panel" style="margin-top:16px"><div class="row" style="justify-content:space-between"><div><h3>Detected tables</h3><p class="hint" id="tableSummary">Belum ada hasil.</p></div><button class="btn" id="downloadAllTables" disabled>Download all PNG</button></div><div id="tableResults" class="grid"></div></section>`;
 const fileInput=$('#tablePdf'), scan=$('#scanTables'), manual=$('#addManualTable'), status=$('#tableStatus'), results=$('#tableResults'), summary=$('#tableSummary'), all=$('#downloadAllTables'), debug=$('#tableDebug');
 let captures=[];
 let activePdfTask=null;
 const safeName=s=>String(s||'table').replace(/[^\w.-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,60)||'table';
 const download=(blob,name)=>{const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);};
 function collectGridSegments(operatorList,pdfjs){
   const OPS=pdfjs.OPS, segments=[];
   const add=(x1,y1,x2,y2,source='path')=>{
     if(![x1,y1,x2,y2].every(Number.isFinite))return;
     const dx=Math.abs(x2-x1),dy=Math.abs(y2-y1);
     // Thin filled rectangles and stroked rules are both represented as edges.
     if(dy<=2.8&&dx>=7)segments.push({x1:Math.min(x1,x2),x2:Math.max(x1,x2),y1:(y1+y2)/2,y2:(y1+y2)/2,h:false,source});
     else if(dx<=2.8&&dy>=7)segments.push({x1:(x1+x2)/2,x2:(x1+x2)/2,y1:Math.min(y1,y2),y2:Math.max(y1,y2),h:true,source});
   };
   let ctm=[1,0,0,1,0,0],stack=[];
   const multiply=(m,n)=>[
     m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],
     m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],
     m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]
   ];
   const point=(x,y)=>({x:ctm[0]*x+ctm[2]*y+ctm[4],y:ctm[1]*x+ctm[3]*y+ctm[5]});
   const readPath=(raw,paint='stroke')=>{
     if(!raw||(!ArrayBuffer.isView(raw)&&!Array.isArray(raw)))return;
     let k=0,cur=null,sub=null,edges=[];
     const push=(a,b)=>{if(a&&b)edges.push([a,b]);};
     while(k<raw.length){
       const op=raw[k++];
       if(op===0){cur=point(raw[k++],raw[k++]);sub={...cur};}
       else if(op===1){const p=point(raw[k++],raw[k++]);push(cur,p);cur=p;}
       else if(op===2){const x1=raw[k++],y1=raw[k++],x2=raw[k++],y2=raw[k++],x=raw[k++],y=raw[k++];const p=point(x,y);push(cur,p);cur=p;}
       else if(op===3){raw[k++];raw[k++];const x=raw[k++],y=raw[k++],p=point(x,y);push(cur,p);cur=p;}
       else if(op===4){push(cur,sub);cur=sub;}
       else if(op===5){
         const x=raw[k++],y=raw[k++],w=raw[k++],h=raw[k++];
         const p1=point(x,y),p2=point(x+w,y),p3=point(x+w,y+h),p4=point(x,y+h);
         push(p1,p2);push(p2,p3);push(p3,p4);push(p4,p1);cur=p1;sub=p1;
       } else break;
     }
     // Fill/even-odd-fill paths often encode grid cells as thin filled rectangles.
     // Close subpaths for fill paints, but ignore broad filled backgrounds later.
     if(paint==='fill'||paint==='eoFill'||paint==='fillStroke'||paint==='eoFillStroke')push(cur,sub);
     for(const [a,b] of edges)add(a.x,a.y,b.x,b.y,paint);
   };
   for(let i=0;i<operatorList.fnArray.length;i++){
     const fn=operatorList.fnArray[i],a=operatorList.argsArray[i]||[];
     if(fn===OPS.save){stack.push(ctm.slice());continue;}
     if(fn===OPS.restore){ctm=stack.pop()||[1,0,0,1,0,0];continue;}
     if(fn===OPS.transform){if(a.length>=6)ctm=multiply(ctm,a);continue;}
     if(fn===OPS.constructPath){
       const paintCode=a[0];
       const paintName=paintCode===OPS.fill?'fill':paintCode===OPS.eoFill?'eoFill':
         paintCode===OPS.fillStroke?'fillStroke':paintCode===OPS.eoFillStroke?'eoFillStroke':'stroke';
       const raw=a[1]?.[0];
       readPath(raw,paintName.toLowerCase());
       continue;
     }
     // Some PDF.js versions expose rectangle as a direct operator.
     if(OPS.rectangle!==undefined&&fn===OPS.rectangle&&a.length>=4){
       const [x,y,w,h]=a,p1=point(x,y),p2=point(x+w,y),p3=point(x+w,y+h),p4=point(x,y+h);
       add(p1.x,p1.y,p2.x,p2.y,'rectangle');add(p2.x,p2.y,p3.x,p3.y,'rectangle');
       add(p3.x,p3.y,p4.x,p4.y,'rectangle');add(p4.x,p4.y,p1.x,p1.y,'rectangle');
     }
   }
   return segments;
 }
 function detectGridTables(segments,textItems){
   const EPS=3.5, JOIN_GAP=8;
   const cleanText=(textItems||[]).filter(t=>String(t.str||'').trim());
   const metrics=cleanText.map(t=>{
     const tr=t.transform||[],x=Number(tr[4])||0,y=Number(tr[5])||0;
     const h=Math.max(4,Math.hypot(Number(tr[2])||0,Number(tr[3])||0));
     const w=Math.max(1,Number(t.width)||h*String(t.str||'').length*.45);
     return {item:t,x0:x,x1:x+w,y0:y-h*.28,y1:y+h*.82,cx:x+w/2,cy:y+h*.27,h,w,text:String(t.str||'').trim()};
   });
   const cluster=(values,tol)=>{
     const sorted=values.slice().sort((a,b)=>a-b),out=[];
     for(const v of sorted){
       const last=out[out.length-1];
       if(last&&Math.abs(v-last.mean)<=tol){last.values.push(v);last.mean=last.values.reduce((a,b)=>a+b,0)/last.values.length;}
       else out.push({values:[v],mean:v});
     }
     return out.map(c=>c.mean);
   };
   const mergeLines=(list,isH)=>{
     const sorted=list.map(s=>({p:isH?(s.y1+s.y2)/2:(s.x1+s.x2)/2,
       a:isH?Math.min(s.x1,s.x2):Math.min(s.y1,s.y2),
       b:isH?Math.max(s.x1,s.x2):Math.max(s.y1,s.y2)})).sort((a,b)=>a.p-b.p||a.a-b.a);
     const groups=[];
     for(const line of sorted){
       let g=groups.find(q=>Math.abs(q.p-line.p)<=EPS);
       if(!g){g={p:line.p,parts:[]};groups.push(g);}
       g.parts.push([line.a,line.b]);
     }
     const out=[];
     for(const g of groups){
       g.parts.sort((a,b)=>a[0]-b[0]);let a=null,b=null;
       for(const part of g.parts){
         if(a===null){[a,b]=part;continue;}
         if(part[0]<=b+JOIN_GAP)b=Math.max(b,part[1]);
         else{out.push({p:g.p,a,b});[a,b]=part;}
       }
       if(a!==null)out.push({p:g.p,a,b});
     }
     return out;
   };
   const boxes=[];
   // Grid components are still kept separate so adjacent tables do not borrow
   // each other's rules. A cell may have one missing side: thin/segmented rules
   // are common in report PDFs, especially around shaded subtotal/header rows.
   const parent=segments.map((_,i)=>i);
   const find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
   const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
   for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
     const a=segments[i],b=segments[j];if(a.h===b.h)continue;
     const h=a.h?b:a,v=a.h?a:b,x=v.x1,y=h.y1;
     if(x>=Math.min(h.x1,h.x2)-EPS-2&&x<=Math.max(h.x1,h.x2)+EPS+2&&
        y>=Math.min(v.y1,v.y2)-EPS-2&&y<=Math.max(v.y1,v.y2)+EPS+2)join(i,j);
   }
   const components=new Map();
   segments.forEach((s,i)=>{const k=find(i);if(!components.has(k))components.set(k,[]);components.get(k).push(s);});
   for(const component of components.values()){
     const hs=mergeLines(component.filter(s=>!s.h),true);
     const vs=mergeLines(component.filter(s=>s.h),false);
     const xs=cluster(vs.map(s=>s.p),EPS),ys=cluster(hs.map(s=>s.p),EPS);
     if(xs.length<2||ys.length<2)continue;
     const sideH=(y,x1,x2)=>hs.some(s=>Math.abs(s.p-y)<=EPS+1&&s.a<=x1+EPS+JOIN_GAP&&s.b>=x2-EPS-JOIN_GAP);
     const sideV=(x,y1,y2)=>vs.some(s=>Math.abs(s.p-x)<=EPS+1&&s.a<=y1+EPS+JOIN_GAP&&s.b>=y2-EPS-JOIN_GAP);
     const cells=[];
     for(let xi=0;xi<xs.length-1;xi++){
       const x1=xs[xi],x2=xs[xi+1];if(x2-x1<7)continue;
       for(let yi=0;yi<ys.length-1;yi++){
         const y1=ys[yi],y2=ys[yi+1];if(y2-y1<6)continue;
         const sides=[sideH(y1,x1,x2),sideH(y2,x1,x2),sideV(x1,y1,y2),sideV(x2,y1,y2)];
         if(sides.filter(Boolean).length<3)continue;
         // Use glyph-box intersection rather than a single baseline point.
         // This keeps wrapped text and glyphs close to borders in the cell.
         const cellText=metrics.filter(t=>t.x1>=x1-2.5&&t.x0<=x2+2.5&&
           t.y1>=y1-2.5&&t.y0<=y2+2.5);
         cells.push({xi,yi,x1,x2,y1,y2,cellText,sides});
       }
     }
     if(!cells.length)continue;
     const byKey=new Map(cells.map((c,i)=>[`${c.xi},${c.yi}`,i]));
     const cp=cells.map((_,i)=>i),fc=i=>cp[i]===i?i:(cp[i]=fc(cp[i]));
     const jc=(a,b)=>{a=fc(a);b=fc(b);if(a!==b)cp[b]=a;};
     cells.forEach((c,i)=>{
       for(const key of [`${c.xi+1},${c.yi}`,`${c.xi-1},${c.yi}`,`${c.xi},${c.yi+1}`,`${c.xi},${c.yi-1}`]){
         const n=byKey.get(key);if(n!==undefined)jc(i,n);
       }
     });
     const groups=new Map();
     cells.forEach((c,i)=>{const k=fc(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(c);});
     for(const group of groups.values()){
       const rowBands=new Set(group.map(c=>c.yi)),colBands=new Set(group.map(c=>c.xi));
       const populated=group.filter(c=>c.cellText.length);
       const left=Math.min(...group.map(c=>c.x1)),right=Math.max(...group.map(c=>c.x2));
       const bottom=Math.min(...group.map(c=>c.y1)),top=Math.max(...group.map(c=>c.y2));
       const coverage=populated.length/Math.max(1,group.length);
       // Previous >=4 cells and 25% text-coverage gates rejected legitimate
       // merged header/subheader cells. Geometry + multiple populated cells
       // are enough; retain minimum width/height and at least 2 row/col bands.
       if(group.length<3||rowBands.size<2||colBands.size<2||populated.length<2)continue;
       if(right-left<38||top-bottom<18||coverage<0.10)continue;
       const textCount=populated.reduce((n,c)=>n+c.cellText.length,0);
       boxes.push({left,bottom,right,top,textCount,cellCount:group.length,rowCount:rowBands.size,columnCount:colBands.size,source:'vector'});
     }
   }
   // Join split table panels/subheaders with a more forgiving width and gap test.
   const merged=[];
   boxes.sort((a,b)=>b.top-a.top||a.left-b.left);
   for(const box of boxes){
     let target=null;
     for(const candidate of merged){
       const overlap=Math.max(0,Math.min(candidate.right,box.right)-Math.max(candidate.left,box.left));
       const minWidth=Math.min(candidate.right-candidate.left,box.right-box.left);
       const similarity=minWidth>0?overlap/minWidth:0;
       const leftDelta=Math.abs(candidate.left-box.left),rightDelta=Math.abs(candidate.right-box.right);
       const gap=candidate.bottom-box.top;
       const localText=metrics.filter(t=>t.cy<Math.max(candidate.bottom,box.bottom)+2&&t.cy>Math.min(candidate.top,box.top)-2&&
         t.x1>=Math.min(candidate.left,box.left)-5&&t.x0<=Math.max(candidate.right,box.right)+5);
       const hasRule=hsomeBridge(segments,candidate,box);
       const recurringColumns=localText.length>=4&&cluster(localText.map(t=>t.x0),Math.max(5,localText.reduce((n,t)=>n+t.h,0)/localText.length*.9)).length>=2;
       // Multi-line indicator/group labels can sit between vector fragments.
       // Do not treat that text as a reason to split one logical table.
       const continuation=hasRule||recurringColumns;
       if(similarity>=0.70&&leftDelta<=24&&rightDelta<=24&&gap>=-8&&gap<=48&&
          (!localText.length||continuation)){target=candidate;break;}
     }
     if(target){
       target.left=Math.min(target.left,box.left);target.right=Math.max(target.right,box.right);
       target.bottom=Math.min(target.bottom,box.bottom);target.top=Math.max(target.top,box.top);
       target.textCount+=box.textCount;target.cellCount+=box.cellCount;
       target.rowCount+=box.rowCount;target.columnCount=Math.max(target.columnCount,box.columnCount);
     }else merged.push({...box});
   }
   function hsomeBridge(all,a,b){
     const left=Math.max(a.left,b.left)-8,right=Math.min(a.right,b.right)+8;
     return all.some(s=>!s.h&&Math.abs(s.y1-s.y2)<=2.8&&
       s.y1>Math.min(a.bottom,b.bottom)-4&&s.y1<Math.max(a.top,b.top)+4&&
       Math.min(s.x1,s.x2)<=left&&Math.max(s.x1,s.x2)>=right);
   }
   // Structural text fallback for report tables with repeated subgroup columns.
   // It groups wrapped lines into logical rows, then detects recurring indicator /
   // group / value columns across a contiguous vertical block.
   const fallback=[];
   if(metrics.length>=10){
     const avgH=metrics.reduce((n,t)=>n+t.h,0)/metrics.length;
     const sorted=metrics.slice().sort((a,b)=>b.cy-a.cy||a.x0-b.x0);
     const baselines=[];
     for(const t of sorted){
       let row=baselines.find(r=>Math.abs(r.cy-t.cy)<=Math.max(2.4,avgH*.48));
       if(!row){row={cy:t.cy,items:[]};baselines.push(row);}
       row.items.push(t);
       row.cy=row.items.reduce((n,q)=>n+q.cy,0)/row.items.length;
     }
     baselines.sort((a,b)=>b.cy-a.cy);
     // Merge adjacent baselines into one logical row when they are close enough
     // to be wrapped text in the same indicator/subgroup record.
     const logicalRows=[];
     for(const line of baselines){
       const prev=logicalRows[logicalRows.length-1];
       const gap=prev?prev.cy-line.cy:Infinity;
       const prevItems=prev?prev.items:[];
       const currentLeft=Math.min(...line.items.map(t=>t.x0));
       const prevLeft=prevItems.length?Math.min(...prevItems.map(t=>t.x0)):currentLeft;
       const closeWrap=prev&&gap<=Math.max(13,avgH*1.9)&&
         (Math.abs(currentLeft-prevLeft)<=Math.max(24,avgH*3) ||
          line.items.length<=2 || prevItems.length<=2);
       if(closeWrap){
         prev.items.push(...line.items);
         prev.cy=prev.items.reduce((n,t)=>n+t.cy,0)/prev.items.length;
         prev.bottom=Math.min(prev.bottom??Infinity,...line.items.map(t=>t.y0));
         prev.top=Math.max(prev.top??-Infinity,...line.items.map(t=>t.y1));
       }else{
         logicalRows.push({cy:line.cy,items:line.items.slice(),
           bottom:Math.min(...line.items.map(t=>t.y0)),top:Math.max(...line.items.map(t=>t.y1))});
       }
     }
     // A table may contain larger vertical gaps between indicator blocks.
     // Split only on clearly paragraph-sized gaps, not on ordinary wrapped rows.
     const blocks=[];let block=[];
     for(const row of logicalRows){
       const prev=block[block.length-1];
       if(prev&&prev.cy-row.cy>Math.max(42,avgH*5.2)){
         if(block.length)blocks.push(block);
         block=[];
       }
       block.push(row);
     }
     if(block.length)blocks.push(block);

     for(const rowsBlock of blocks){
       if(rowsBlock.length<4)continue;
       const items=rowsBlock.flatMap(r=>r.items);
       if(items.length<12)continue;
       const tol=Math.max(6,avgH*.95);
       const anchors=cluster(items.map(t=>t.x0),tol);
       const supported=anchors.map(x=>({
         x,
         rows:new Set(rowsBlock.filter(r=>r.items.some(t=>Math.abs(t.x0-x)<=tol)).map(r=>r))
       })).filter(a=>a.rows.size>=Math.max(3,Math.ceil(rowsBlock.length*.30)));
       if(supported.length<3)continue;

       // Each logical row needs at least two separated column regions, while
       // repeated subgroup labels (e.g. All companies / Exporters / Non-exporters)
       // are allowed to occupy the same second-column anchor on consecutive rows.
       const multiRows=rowsBlock.filter(r=>{
         const hits=supported.filter(a=>r.items.some(t=>Math.abs(t.x0-a.x)<=tol));
         const distinct=hits.map(a=>a.x).filter((x,i,arr)=>i===0||x-arr[i-1]>Math.max(18,avgH*2));
         return distinct.length>=2;
       }).length;
       if(multiRows<Math.max(3,Math.ceil(rowsBlock.length*.38)))continue;

       const left=Math.min(...items.map(t=>t.x0)),right=Math.max(...items.map(t=>t.x1));
       const bottom=Math.min(...items.map(t=>t.y0)),top=Math.max(...items.map(t=>t.y1));
       if(right-left<100||top-bottom<42)continue;
       const rowSupport=rowsBlock.filter(r=>r.items.length>=2).length;
       if(rowSupport<Math.max(3,Math.ceil(rowsBlock.length*.45)))continue;

       // Reject prose-like blocks: table rows have recurring x anchors and
       // meaningful horizontal spread beyond a single paragraph column.
       const sortedAnchors=supported.map(a=>a.x).sort((a,b)=>a-b);
       const separated=sortedAnchors.filter((x,i)=>i===0||x-sortedAnchors[i-1]>=Math.max(22,avgH*2)).length;
       if(separated<3)continue;
       fallback.push({left:left-3,right:right+3,bottom:bottom-3,top:top+3,
         textCount:items.length,cellCount:items.length,rowCount:rowsBlock.length,
         columnCount:separated,source:'text-structure'});
     }
   }
   // Merge duplicate vector/text candidates, but never fuse distant tables.
   const all=[...merged];
   for(const b of fallback){
     const duplicate=all.find(a=>{
       const ix=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left));
       const iy=Math.max(0,Math.min(a.top,b.top)-Math.max(a.bottom,b.bottom));
       const inter=ix*iy,area=Math.min((a.right-a.left)*(a.top-a.bottom),(b.right-b.left)*(b.top-b.bottom));
       return area>0&&inter/area>.45;
     });
     if(!duplicate)all.push(b);
   }
   all.sort((a,b)=>b.top-a.top||a.left-b.left);
   return all;
 }
 const captureModule=await import('./table-capture.js');
 async function renderCrop(page,box){return captureModule.capturePdfTable({page,bounds:box,scale:3,format:'image/png',padding:2});}
 async function openBoundsEditor(item){
   const pdfPage=item.pdfPage, previewScale=1.15, viewport=pdfPage.getViewport({scale:previewScale});
   const overlay=document.createElement('div');overlay.className='mf-table-editor-overlay';
   overlay.innerHTML=`<section class="panel mf-table-editor"><div class="row" style="justify-content:space-between"><div><h3>Correct table bounds · Page ${item.page}</h3><p class="hint">Tarik kotak pada tabel. Area yang dipilih akan disimpan sebagai koordinat PDF.</p></div><button class="btn" data-close>Close</button></div><div class="mf-table-editor-scroll"><div class="mf-table-editor-stage"><canvas class="mf-table-page"></canvas><canvas class="mf-table-selection"></canvas></div></div><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-reset>Reset detected bounds</button><button class="btn primary" data-apply>Apply bounds & recapture</button></div><p class="hint" data-editor-status>Drag untuk memilih ulang area tabel.</p></section>`;
   document.body.appendChild(overlay);
   const close=()=>overlay.remove();overlay.querySelector('[data-close]').onclick=close;
   const pageCanvas=overlay.querySelector('.mf-table-page'),selection=overlay.querySelector('.mf-table-selection');
   pageCanvas.width=Math.ceil(viewport.width);pageCanvas.height=Math.ceil(viewport.height);selection.width=pageCanvas.width;selection.height=pageCanvas.height;
   const pageCtx=pageCanvas.getContext('2d',{alpha:false});pageCtx.fillStyle='#fff';pageCtx.fillRect(0,0,pageCanvas.width,pageCanvas.height);
   await pdfPage.render({canvasContext:pageCtx,viewport,background:'#fff'}).promise;
   const ctx=selection.getContext('2d');let start=null,rect=null;
   const draw=()=>{ctx.clearRect(0,0,selection.width,selection.height);if(!rect)return;ctx.fillStyle='rgba(35,75,56,.12)';ctx.fillRect(rect.left,rect.top,rect.right-rect.left,rect.bottom-rect.top);ctx.strokeStyle='#d93636';ctx.lineWidth=2;ctx.strokeRect(rect.left,rect.top,rect.right-rect.left,rect.bottom-rect.top);};
   const initial=captureModule.pdfBoundsToViewportRect(viewport,item.bounds);rect=initial;draw();
   const point=e=>{const r=selection.getBoundingClientRect();return {x:(e.clientX-r.left)*selection.width/r.width,y:(e.clientY-r.top)*selection.height/r.height};};
   selection.onpointerdown=e=>{selection.setPointerCapture(e.pointerId);start=point(e);rect={left:start.x,top:start.y,right:start.x,bottom:start.y};draw();};
   selection.onpointermove=e=>{if(!start)return;const p=point(e);rect={left:Math.min(start.x,p.x),top:Math.min(start.y,p.y),right:Math.max(start.x,p.x),bottom:Math.max(start.y,p.y)};draw();};
   selection.onpointerup=()=>{start=null;};
   overlay.querySelector('[data-reset]').onclick=()=>{rect=captureModule.pdfBoundsToViewportRect(viewport,item.detectedBounds);draw();};
   overlay.querySelector('[data-apply]').onclick=async()=>{try{if(!rect||rect.right-rect.left<4||rect.bottom-rect.top<4)throw Error('Pilih area tabel yang lebih besar.');const bounds=captureModule.viewportRectToPdfBounds(viewport,rect);const result=await renderCrop(pdfPage,bounds);item.bounds=bounds;item.blob=result.blob;item.width=result.width;item.height=result.height;item.url&&URL.revokeObjectURL(item.url);item.url=URL.createObjectURL(item.blob);item.preview.src=item.url;item.meta.textContent=`${item.width} × ${item.height}px · corrected`;item.saveButton.onclick=()=>download(item.blob,item.filename);overlay.querySelector('[data-editor-status]').textContent='Bounding box diperbarui.';setTimeout(close,350);}catch(e){overlay.querySelector('[data-editor-status]').textContent=e.message;}};
 }
 manual.onclick=async()=>{
   const file=fileInput.files?.[0];if(!file){toast('Pilih PDF dulu.');return;}
   const pageNo=Number(prompt('Nomor halaman PDF untuk tabel manual:','1'));
   if(!Number.isInteger(pageNo)||pageNo<1){toast('Nomor halaman tidak valid.');return;}
   const raw=prompt('Masukkan koordinat PDF: left,right,bottom,top\nContoh: 50,550,120,420');
   if(!raw)return;
   const values=raw.split(',').map(v=>Number(v.trim()));
   if(values.length!==4||!values.every(Number.isFinite)){toast('Format koordinat tidak valid.');return;}
   let task;
   try{
     manual.disabled=true;status.textContent='Membuat capture manual…';
     const pdfjs=await import('./vendor/pdfjs/pdf.mjs');
     pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.mjs',document.baseURI).href;
     task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())});
     const pdf=await task.promise;
     if(pageNo>pdf.numPages)throw new Error('Nomor halaman melebihi jumlah halaman PDF.');
     const page=await pdf.getPage(pageNo);
     const bounds={left:values[0],right:values[1],bottom:values[2],top:values[3]};
     const rendered=await renderCrop(page,bounds);
     const item={page:pageNo,index:captures.filter(c=>c.page===pageNo).length+1,blob:rendered.blob,url:URL.createObjectURL(rendered.blob),width:rendered.width,height:rendered.height,bounds,manual:true};
     captures.push(item);
     const card=document.createElement('article');card.className='table-capture-card';
     card.innerHTML=`<div class="row" style="justify-content:space-between"><b>Page ${item.page} · Manual table</b><small>${item.width} × ${item.height}px</small></div><img alt="Manual table capture" src="${item.url}" style="display:block;width:100%;height:auto;max-height:340px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:8px;margin:10px 0"><button class="btn" data-save>Download PNG</button>`;
     card.querySelector('[data-save]').onclick=()=>download(item.blob,`${safeName(file.name.replace(/\.pdf$/i,''))}_page-${item.page}_manual-table-${item.index}.png`);
     results.appendChild(card);all.disabled=false;summary.textContent=`${captures.length} tabel tersedia (termasuk pilihan manual).`;status.textContent='Capture manual berhasil.';
   }catch(e){console.error(e);status.textContent='Capture manual gagal: '+e.message;toast(e.message);}
   finally{manual.disabled=false;if(task)try{await task.destroy();}catch{}}
 };
 scan.onclick=async()=>{
   const file=fileInput.files?.[0];if(!file){toast('Pilih file PDF dulu.');return;}
   scan.disabled=true;all.disabled=true;captures=[];results.innerHTML='';status.textContent='Membaca PDF…';summary.textContent='Memproses halaman…';
   let loadingTask;
   try{
     if(activePdfTask){try{await activePdfTask.destroy();}catch{}activePdfTask=null;}
     const pdfjs=await import('./vendor/pdfjs/pdf.mjs');
     pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.mjs',document.baseURI).href;
     loadingTask=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())});
     const pdf=await loadingTask.promise;activePdfTask=loadingTask;let found=0, selectable=0;
     for(let n=1;n<=pdf.numPages;n++){
       status.textContent=`Memindai halaman ${n} dari ${pdf.numPages}…`;
       const page=await pdf.getPage(n),tc=await page.getTextContent();
       const textItems=tc.items.filter(i=>typeof i.str==='string'&&i.str.trim());
       if(textItems.length)selectable++;
       const opList=await page.getOperatorList();
       const rules=collectGridSegments(opList,pdfjs);
       const boxes=detectGridTables(rules,textItems);
       const horizontal=rules.filter(s=>!s.h).length,vertical=rules.filter(s=>s.h).length;
       if(debug)debug.textContent=`Debug halaman ${n}: ${horizontal} segmen horizontal · ${vertical} segmen vertikal · ${boxes.length} kandidat kotak.`;
       for(let j=0;j<boxes.length;j++){
         const rendered=await renderCrop(page,boxes[j]);
         const blob=rendered.blob;
         if(!blob)continue;
         const item={page:n,index:j+1,blob,url:URL.createObjectURL(blob),width:rendered.width,height:rendered.height,bounds:{...boxes[j]},detectedBounds:{...boxes[j]},pdfPage:page};
         captures.push(item);found++;
       }
     }
     status.textContent=`Selesai. ${found} kandidat tabel ditemukan.`;
     summary.textContent=`${found} tabel terdeteksi · ${selectable} halaman memiliki teks selectable · ${pdf.numPages} total halaman.`;
     if(!found)results.innerHTML='<p class="hint">Tidak ditemukan struktur tabel berbasis teks. Tabel gambar/scan memang dilewati.</p>';
     captures.forEach((item,i)=>{
       const card=document.createElement('article');card.className='table-capture-card';
       item.filename=`${safeName(file.name.replace(/\.pdf$/i,''))}_page-${item.page}_table-${item.index}.png`;
       card.innerHTML=`<div class="row" style="justify-content:space-between"><b>Page ${item.page} · Table ${item.index}</b><small data-meta>${item.width} × ${item.height}px</small></div><img alt="Table capture preview" src="${item.url}" style="display:block;width:100%;height:auto;max-height:340px;object-fit:contain;background:#fff;border:1px solid var(--line);border-radius:8px;margin:10px 0"><div class="row"><button class="btn" data-edit>Correct bounds</button><button class="btn" data-save>Download PNG</button></div>`;
       item.preview=card.querySelector('img');item.meta=card.querySelector('[data-meta]');item.saveButton=card.querySelector('[data-save]');
       item.saveButton.onclick=()=>download(item.blob,item.filename);
       card.querySelector('[data-edit]').onclick=()=>openBoundsEditor(item);
       results.appendChild(card);
     });
     all.disabled=!captures.length;
     all.onclick=async()=>{
       if(!captures.length)return;
       if(!window.JSZip){toast('JSZip belum tersedia.');return;}
       const zip=new JSZip(),stem=safeName(file.name.replace(/\.pdf$/i,''));
       captures.forEach((c,i)=>zip.file(`${stem}_page-${c.page}_table-${c.index}.png`,c.blob));
       const blob=await zip.generateAsync({type:'blob'});download(blob,`${stem}_tables.zip`);
     };
   }catch(e){console.error(e);status.textContent='Gagal memproses PDF: '+(e.message||e);summary.textContent='Proses gagal.';}
   finally{scan.disabled=false;}
 };
};


render.textcontinuity=()=>{
content.innerHTML=`<section class="panel">
 <div class="panel-head"><div><h2>Text Continuity Repair</h2><p>Samakan teks EPUB dengan PDF. PDF menjadi referensi isi, bukan pemenggalan baris.</p></div></div>
 <div class="grid two">
  <label class="field"><span>File PDF</span><input class="input" id="tcrPdf" type="file" accept=".pdf,application/pdf"><small class="hint">PDF harus memiliki teks yang bisa dipilih, bukan hasil scan.</small></label>
  <label class="field"><span>File EPUB</span><input class="input" id="tcrEpub" type="file" accept=".epub,application/epub+zip"><small class="hint">File asli tidak akan diubah.</small></label>
 </div>
 <div class="row" style="margin-top:14px"><button class="btn primary" id="tcrAnalyze">Bandingkan PDF & EPUB</button><button class="btn" id="tcrReset">Reset</button><span class="hint" id="tcrStatus">Pilih PDF dan EPUB.</span></div>
 <button class="btn" id="tcrMatch" disabled style="display:none">Match</button>
 <div id="tcrStats" style="display:none"></div>
 <div id="tcrPdfMeta" style="display:none"></div><div id="tcrEpubMeta" style="display:none"></div>
 <div id="tcrPdfPreview" style="display:none"></div><div id="tcrEpubPreview" style="display:none"></div>
</section>
<section class="panel" id="tcrResultsPanel" style="margin-top:16px;display:none">
 <div class="panel-head"><div><h3>Hasil perbandingan</h3><p class="hint">Periksa teks yang berbeda, lalu pilih koreksi yang ingin diterapkan.</p></div></div>
 <div id="tcrMatchStats" class="grid" style="margin-bottom:14px"></div>
 <div class="row" style="margin:10px 0;justify-content:space-between;flex-wrap:wrap"><span class="hint" id="tcrRepairSummary">Belum ada hasil.</span><div class="row"><button class="btn" id="tcrSelectAllEligible" disabled>Pilih semua</button><button class="btn" id="tcrSelectNone" disabled>Batal pilih</button><button class="btn primary" id="tcrExportAllSafe" disabled>Perbaiki semua</button><button class="btn primary" id="tcrExportRepair" disabled>Perbaiki pilihan</button></div></div>
 <div class="row" style="margin-bottom:12px"><label class="field" style="max-width:220px"><span>Tampilkan</span><select class="input" id="tcrFilter"><option value="proposal">Yang perlu diperbaiki</option><option value="all">Semua paragraf</option><option value="matched">Cocok</option><option value="review">Perlu diperiksa</option><option value="unmatched">Tidak cocok</option></select></label><span class="hint" id="tcrResultMeta"></span></div>
 <div id="tcrMatches" class="tcr-matches"></div>
</section>
<section class="panel" style="margin-top:16px">
 <p class="hint">Kata dan tanda baca mengikuti PDF setelah pemenggalan baris dibersihkan. Struktur tag dan format EPUB dipertahankan. Kasus yang tidak bisa dipastikan akan dilewati, bukan ditebak.</p>
</section>`;
const pdfInput=$('#tcrPdf'),epubInput=$('#tcrEpub'),run=$('#tcrAnalyze'),matchBtn=$('#tcrMatch'),reset=$('#tcrReset'),status=$('#tcrStatus');
const stats=$('#tcrStats'),pdfMeta=$('#tcrPdfMeta'),epubMeta=$('#tcrEpubMeta'),pdfPreview=$('#tcrPdfPreview'),epubPreview=$('#tcrEpubPreview');
const resultsPanel=$('#tcrResultsPanel'),matchStats=$('#tcrMatchStats'),matchesEl=$('#tcrMatches'),filter=$('#tcrFilter'),resultMeta=$('#tcrResultMeta');
let pdfResult=null,epubResult=null,matchResult=null,repairResult=null;
const repairSelection=new Set();
const readers=()=>import('./tools/text-continuity/readers.js');
const matcher=()=>import('./tools/text-continuity/matcher.js');
const repairApi=()=>import('./tools/text-continuity/repair.js');
const escHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const renderStats=()=>{
 const cards=[
  ['PDF pages',pdfResult?.pageCount??'—',pdfResult?`${pdfResult.pagesWithText} halaman berisi teks`: 'Menunggu PDF'],
  ['PDF text lines',pdfResult?.totalLines??'—',pdfResult?`${pdfResult.totalItems} text items`: 'Menunggu PDF'],
  ['EPUB XHTML files',epubResult?.totalFiles??'—',epubResult?`${epubResult.recoveredFiles||0} dibaca via recovery parser`: 'Menunggu EPUB'],
  ['EPUB text blocks',epubResult?.totalParagraphs??'—',epubResult?`${epubResult.totalHeadings} heading`: 'Menunggu EPUB']
 ];
 stats.innerHTML=cards.map(c=>`<div class="metric"><b>${c[1]}</b><small>${c[0]}</small><small class="hint">${c[2]}</small></div>`).join('');
};
const diffTokens=value=>String(value||'').match(/[A-Za-z0-9À-ÖØ-öø-ÿ]+|[^A-Za-z0-9À-ÖØ-öø-ÿ]+/g)||[];
const renderWordDiff=(target,reference)=>{
 const a=diffTokens(target),b=diffTokens(reference);
 if(a.length>220||b.length>220)return '<p class="hint">Teks panjang: preview kata dibatasi demi menjaga performa. Periksa pasangan teks di atas.</p>';
 const rows=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)rows[i][j]=a[i]===b[j]?rows[i+1][j+1]+1:Math.max(rows[i+1][j],rows[i][j+1]);
 const left=[],right=[];let i=0,j=0;
 while(i<a.length||j<b.length){
  if(i<a.length&&j<b.length&&a[i]===b[j]){left.push(escHtml(a[i]));right.push(escHtml(b[j]));i++;j++;}
  else if(j<b.length&&(i===a.length||rows[i][j+1]>=rows[i+1][j])){right.push('<ins style="background:#dcfce7;color:#166534;text-decoration:none;border-radius:3px;padding:0 1px">'+escHtml(b[j])+'</ins>');j++;}
  else{left.push('<del style="background:#fee2e2;color:#991b1b;border-radius:3px;padding:0 1px">'+escHtml(a[i])+'</del>');i++;}
 }
 return '<div class="tcr-diff-grid"><div><small class="hint">EPUB · bagian yang tidak ada di PDF ditandai merah</small><p style="white-space:pre-wrap;line-height:1.8">'+left.join('')+'</p></div><div><small class="hint">PDF · bagian yang tidak ada di EPUB ditandai hijau</small><p style="white-space:pre-wrap;line-height:1.8">'+right.join('')+'</p></div></div>';
};
const eligibleResults=()=> (matchResult?.results||[]).filter(r=>r.proposal&&repairResult?.eligible?.[r.block.id]?.ok);
const selectableResults=()=> (matchResult?.results||[]).filter(r=>r.proposal&&(repairResult?.eligible?.[r.block.id]?.ok||repairResult?.eligible?.[r.block.id]?.selectable));
const selectedEligibleIds=()=>[...repairSelection].filter(id=>!!repairResult?.eligible?.[id]?.ok);
const updateRepairControls=()=>{
 const eligible=eligibleResults(),safeSelected=selectedEligibleIds();
 const summary=$("#tcrRepairSummary"),exportBtn=$("#tcrExportRepair"),allBtn=$("#tcrSelectAllEligible"),noneBtn=$("#tcrSelectNone"),autoBtn=$("#tcrExportAllSafe");
 if(summary)summary.textContent=safeSelected.length+" dipilih · "+eligible.length+" koreksi aman tersedia · "+(repairResult?.summary.skipped||0)+" dilewati.";
 if(exportBtn)exportBtn.disabled=!safeSelected.length;
 if(allBtn)allBtn.disabled=!eligible.length||repairSelection.size===eligible.length;
 if(noneBtn)noneBtn.disabled=!repairSelection.size;
 if(autoBtn)autoBtn.disabled=!eligible.length;
 matchesEl.querySelectorAll("[data-tcr-repair]").forEach(box=>{box.checked=repairSelection.has(box.dataset.tcrRepair);});
};
const renderMatches=()=>{
 if(!matchResult)return;
 const f=filter.value;
 const rows=matchResult.results.filter(x=>f==='all'||(f==='proposal'?!!x.proposal:x.status===f));
 resultMeta.textContent=`Menampilkan ${rows.length} dari ${matchResult.counts.total} blok EPUB`;
 matchesEl.innerHTML=rows.map((r,i)=>{
  const score=Math.round(r.score*100),badge=r.status==='matched'?'tcr-good':r.status==='review'?'tcr-warn':'tcr-bad';
  return `<article class="tcr-match">
   <div class="row tcr-match-head"><b>Paragraf ${r.block.blockIndex+1}</b><span class="${badge}">${score}% cocok</span></div>
   <div class="tcr-diff-grid">
    <div><small class="hint">EPUB TARGET</small><p>${escHtml(r.block.text)}</p></div>
    <div><small class="hint">PDF REFERENCE ${r.candidate?`· halaman ${r.candidate.pageStart && r.candidate.pageEnd && r.candidate.pageStart!==r.candidate.pageEnd ? `${r.candidate.pageStart}–${r.candidate.pageEnd}` : r.candidate.page}, baris ${r.candidate.startLine}–${r.candidate.endLine}${r.candidate.spansPages?' · lintas halaman':''}`:''}</small><p>${r.candidate?escHtml(r.candidate.text):'<em>Tidak ditemukan pasangan yang meyakinkan.</em>'}</p></div>
   </div>
   
   ${r.candidate?renderWordDiff(r.block.text,r.candidate.text):''}
   ${r.proposal?`<div class="tcr-proposal"><small>KOREKSI SESUAI PDF</small><p>${escHtml(r.proposal)}</p></div>`:''}
   ${r.proposal?(()=>{const state=repairResult?.eligible?.[r.block.id];const canSelect=!!(state?.ok||state?.selectable);return `<div style="margin-top:10px"><label class="check"><input type="checkbox" data-tcr-repair="${escHtml(r.block.id)}" ${repairSelection.has(r.block.id)?'checked':''} ${canSelect?'':'disabled'}> ${state?.ok?'Pilih koreksi ini':'Koreksi belum aman'}</label>${state?.ok?'':`<p class="hint" style="margin:6px 0 0 24px">${escHtml(state?.reason||'Belum diperiksa oleh Repair Engine.')}</p>`}</div>`;})():''}
  </article>`;
 }).join('')||'<p class="hint">Tidak ada hasil pada filter ini.</p>';
 updateRepairControls();
};
run.onclick=async()=>{
 const pf=pdfInput.files?.[0],ef=epubInput.files?.[0];
 if(!pf||!ef){toast('Pilih PDF dan EPUB terlebih dahulu.');return;}
 run.disabled=true;matchBtn.disabled=true;pdfResult=epubResult=matchResult=repairResult=null;repairSelection.clear();$('#tcrRepairSummary').textContent='Belum ada kandidat yang diperiksa untuk ekspor.';$('#tcrExportRepair').disabled=true;$('#tcrSelectAllEligible').disabled=true;$('#tcrSelectNone').disabled=true;$('#tcrExportAllSafe').disabled=true;resultsPanel.style.display='none';stats.innerHTML='';pdfPreview.innerHTML='';epubPreview.innerHTML='';
 try{
  const api=await readers();
  status.textContent='Membaca PDF…';
  pdfResult=await api.readPdfReference(pf,p=>{status.textContent=`Membaca PDF · halaman ${p.current}/${p.total}…`;});
  pdfMeta.textContent=`${pdfResult.name} · ${pdfResult.pageCount} halaman · ${pdfResult.totalItems} text items · ${pdfResult.totalLines} baris`;
  pdfPreview.innerHTML=pdfResult.sample.map(page=>`<article class="tcr-sample"><div class="row" style="justify-content:space-between"><b>Page ${page.page}</b><small>${page.lines.length} baris</small></div>${page.lines.slice(0,12).map(line=>`<div>${escHtml(line)}</div>`).join('')}${page.lines.length>12?`<small class="hint">… ${page.lines.length-12} baris lainnya</small>`:''}</article>`).join('');
  status.textContent='Membaca struktur EPUB…';
  epubResult=await api.readEpubTarget(ef,p=>{status.textContent=`Membaca EPUB · dokumen ${p.current}/${p.total}…`;});
  epubMeta.textContent=`${epubResult.name} · ${epubResult.totalFiles} XHTML dibaca · ${epubResult.recoveredFiles||0} via recovery · ${epubResult.totalParagraphs} blok teks`;
  epubPreview.innerHTML=`<div class="tcr-docs">${epubResult.documents.map(d=>`<div class="tcr-doc"><span>${escHtml(d.path)}</span><small>${d.validXml?'XML valid':d.recoveredHtml?'HTML recovery · XML invalid':'Gagal dibaca'} · ${d.paragraphCount} blok</small></div>`).join('')}</div><div class="tcr-samples"><b>Contoh blok teks pertama</b>${epubResult.sample.map(p=>`<article class="tcr-sample"><div class="row" style="justify-content:space-between"><b>${escHtml(p.tag.toUpperCase())}</b><small>${escHtml(p.file)}</small></div><div>${escHtml(p.text)}</div></article>`).join('')}</div>`;
  renderStats();matchBtn.disabled=false;status.textContent='File terbaca. Membandingkan teks…';matchBtn.click();
 }catch(e){console.error(e);status.textContent='Gagal membaca file: '+e.message;toast(e.message);renderStats();}
 finally{run.disabled=false;}
};
matchBtn.onclick=async()=>{
 if(!pdfResult||!epubResult)return;
 matchBtn.disabled=true;status.textContent='Mencocokkan teks PDF dan EPUB…';
 try{
  const api=await matcher();
  matchResult=await api.matchPdfToEpub(pdfResult,epubResult,p=>{status.textContent=`Matching teks · ${p.current}/${p.total} blok EPUB…`;});
  status.textContent='Memeriksa koreksi yang aman…';
  const repair=await repairApi();
  repairResult=await repair.inspectRepairCandidates(epubResult,matchResult.results);
  repairSelection.clear();
  const c=matchResult.counts;
  matchStats.innerHTML=[['Total paragraf',c.total],['Perlu diperbaiki',c.proposals],['Perlu diperiksa',c.review],['Sudah cocok',c.matched]].map(x=>`<div class="metric"><b>${x[1]}</b><small>${x[0]}</small></div>`).join('');
  resultsPanel.style.display='block';renderMatches();updateRepairControls();status.textContent=`Selesai. ${repairResult.summary.eligible} koreksi aman tersedia.`;
  resultsPanel.scrollIntoView({behavior:'smooth',block:'start'});
 }catch(e){console.error(e);status.textContent='Matching gagal: '+e.message;toast(e.message);}
 finally{matchBtn.disabled=false;}
};
filter.onchange=renderMatches;
matchesEl.addEventListener('change',e=>{
 const box=e.target.closest('[data-tcr-repair]');
 if(!box)return;
 const id=box.dataset.tcrRepair;
 if(box.checked)repairSelection.add(id);else repairSelection.delete(id);
 updateRepairControls();
});
$('#tcrSelectAllEligible').onclick=()=>{eligibleResults().forEach(r=>repairSelection.add(r.block.id));renderMatches();toast('Semua kandidat yang lolos pemeriksaan struktur dipilih.');};
$('#tcrSelectNone').onclick=()=>{repairSelection.clear();renderMatches();};
const exportRepair=async(ids,button,message)=>{
 if(!ids.length)return toast('Tidak ada kandidat aman untuk diperbaiki.');
 button.disabled=true;status.textContent=message;
 try{
  const api=await repairApi();
  const output=await api.buildRepairedEpub(epubResult,matchResult.results,ids,repairResult);
  const originalName=epubInput.files?.[0]?.name||'book.epub';
  download(output.blob,originalName.replace(/\.epub$/i,'')+'_repaired.epub');
  status.textContent='EPUB baru berhasil dibuat: '+output.repairedCount+' blok diperbaiki pada '+output.changedFiles+' file XHTML. File asli tidak diubah. Jalankan EPUBCheck pada hasilnya.';
  toast('EPUB hasil perbaikan diunduh.');
 }catch(e){console.error(e);status.textContent='Ekspor gagal: '+e.message;toast('Export failed: '+e.message);}
 finally{updateRepairControls();}
};
$('#tcrExportRepair').onclick=()=>exportRepair(selectedEligibleIds(),$('#tcrExportRepair'),'Menerapkan koreksi pilihan…');
$('#tcrExportAllSafe').onclick=()=>exportRepair(eligibleResults().map(r=>r.block.id),$('#tcrExportAllSafe'),'Memperbaiki semua kandidat yang lolos pemeriksaan struktur…');
reset.onclick=()=>{pdfInput.value='';epubInput.value='';pdfResult=epubResult=matchResult=repairResult=null;repairSelection.clear();$('#tcrRepairSummary').textContent='Belum ada kandidat yang diperiksa untuk ekspor.';$('#tcrExportRepair').disabled=true;$('#tcrSelectAllEligible').disabled=true;$('#tcrSelectNone').disabled=true;$('#tcrExportAllSafe').disabled=true;stats.innerHTML='';matchStats.innerHTML='';matchesEl.innerHTML='';resultsPanel.style.display='none';pdfMeta.textContent='Belum ada PDF yang dibaca.';epubMeta.textContent='Belum ada EPUB yang dibaca.';pdfPreview.innerHTML='<p class="hint">Preview baris teks PDF akan muncul di sini.</p>';epubPreview.innerHTML='<p class="hint">Daftar dokumen dan paragraf XHTML akan muncul di sini.</p>';status.textContent='Pilih PDF dan EPUB.';matchBtn.disabled=true;};
};

go('home');
})();