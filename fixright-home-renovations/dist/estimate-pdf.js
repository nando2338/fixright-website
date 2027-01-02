// Draws an estimate as a real PDF on this device, so it can be downloaded or shared. Nothing is uploaded.
// jspdf-4.2.1.min.js is the jsPDF library (MIT license); it only loads when an estimate is opened.
let library=null,logo=null;
const load=()=>library??=new Promise((done,fail)=>{
  const s=document.createElement('script');s.src='jspdf-4.2.1.min.js';
  s.onload=()=>done(window.jspdf.jsPDF);s.onerror=()=>{library=null;s.remove();fail(Error('pdf library'));};
  document.head.append(s);
});
const loadLogo=()=>logo??=new Promise((done,fail)=>{
  const i=new Image();i.onload=()=>done(i);i.onerror=()=>{logo=null;fail(Error('logo'));};i.src='fixright-logo.png';
});
// The PDF's built-in letters cover Spanish and English, not emoji or other alphabets.
export const printable=text=>String(text).normalize('NFC').replace(/[\u00a0\u2000-\u200a\u202f]/g,' ').replace(/\r\n?/g,'\n').replace(/\t/g,'  ').replace(/\u2212/g,'-').replace(/\u2032/g,"'").replace(/\u2033/g,'"')
  .replace(/[^\n\x20-\x7e\u00a1-\u00ff‘’“”–—…•€™]/gu,'');
// Some phones and browsers drop a file name that has accents.
export const fileName=parts=>(parts.filter(Boolean).join(' - ').normalize('NFD').replace(/[^\x20-\x7e]/g,'').replace(/[\\/:*?"<>|\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,110)||'FixRight')+'.pdf';
// doc: {name,company,heading,facts:[[label,value]],items:[{text,amount,detail}],totals:[[label,amount]],sections:[[title,text]]}. The last total is the big one.
export async function estimatePdf({name,company,heading,facts,items,totals,sections}){
  const [JsPDF,picture]=await Promise.all([load(),loadLogo()]);
  const pdf=new JsPDF({unit:'pt',format:'letter',compress:true}),left=54,right=558,bottom=738,ink='#102b40',soft='#4a6072';
  let y=54;
  const style=(size,weight='normal',color=ink)=>{pdf.setFont('helvetica',weight);pdf.setFontSize(size);pdf.setTextColor(color);};
  const room=need=>{if(y+need>bottom){pdf.addPage();y=60;}};
  const wrap=(text,width)=>pdf.splitTextToSize(printable(text),width);
  const line=(width,color)=>{pdf.setLineWidth(width);pdf.setDrawColor(color);pdf.line(left,y,right,y);};
  pdf.setProperties({title:name.replace(/\.pdf$/,''),author:'FixRight Home Renovations LLC'});
  pdf.addImage(picture,'PNG',left,y-10,126,126*picture.naturalHeight/picture.naturalWidth,'logo','FAST');
  company.forEach((text,n)=>{style(10.5,n?'normal':'bold');pdf.text(printable(text),right,y+4+n*15,{align:'right'});});
  y+=138;
  style(26,'bold');pdf.text(printable(heading),left,y);y+=28;
  for(const [label,value] of facts){
    style(11,'bold');const rows=wrap(value,right-left-90);room(rows.length*15);
    style(11,'normal',soft);pdf.text(printable(label),left,y);
    style(11,'bold');pdf.text(rows,left+90,y,{lineHeightFactor:15/11});y+=rows.length*15+3;
  }
  y+=8;line(1.5,ink);y+=18;
  for(const {text,amount,detail} of items){
    style(11);const rows=wrap(text,right-left-110);room(rows.length*15+(detail?14:0)+12);
    pdf.text(rows,left,y,{lineHeightFactor:15/11});pdf.text(printable(amount),right,y,{align:'right'});y+=rows.length*15;
    if(detail){style(9.5,'normal',soft);pdf.text(wrap(detail,right-left-110),left,y);y+=14;}
    y-=5;line(.5,'#d7dce2');y+=18;
  }
  room(totals.length*18+14);
  totals.forEach(([label,amount],n)=>{
    const last=n===totals.length-1;if(last)y+=6;
    style(last?16:11,last?'bold':'normal');pdf.text(printable(label),left,y);pdf.text(printable(amount),right,y,{align:'right'});y+=18;
  });
  for(const [title,text] of sections){
    room(58);y+=16;style(13,'bold');pdf.text(printable(title),left,y);y+=18;
    style(11);for(const row of wrap(text,right-left)){room(15);style(11);pdf.text(row,left,y);y+=15;}
  }
  const pages=pdf.getNumberOfPages();
  if(pages>1)for(let n=1;n<=pages;n++){pdf.setPage(n);style(9,'normal',soft);pdf.text(n+' / '+pages,right,766,{align:'right'});}
  return new File([pdf.output('blob')],name,{type:'application/pdf'});
}
