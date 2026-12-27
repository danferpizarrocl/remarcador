/* Dibujo de la instalación: el medidor central y, aguas abajo, cada remarcador de la casa. */
(function(root){
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
  function rayo(x,y,s,c){return '<path transform="translate('+x+' '+y+') scale('+s+')" d="M3 -12L-7 2H-1L-3 12L7 -2H1Z" fill="'+c+'"/>'}
  function corto(t,ancho,tam){
    var n=Math.floor(ancho/(tam*.57));
    /* Que no se pierda el número: "Remarcador 12" → "Rem. 12" */
    if(t.length>n)t=t.replace(/^Remarcador (?=\d+$)/,'Rem. ').replace(/^Casa principal$/,'Principal');
    return t.length>n?t.slice(0,n-1).trim()+'…':t;
  }
  function txt(x,y,t,tam,peso,clase,ancla){return t?'<text x="'+x+'" y="'+y+'" font-size="'+tam+'" font-weight="'+peso+'" class="'+clase+'" text-anchor="'+(ancla||'middle')+'">'+esc(t)+'</text>':''}
  var AZUL='#12263F',AMA='#FFC83D';

  /* nodos = [{n:nombre, a:línea chica, b:línea fuerte, e:'ok'|'toca'|'espera', p:casa principal, i:índice para tocar}] */
  function dibujar(central,nodos,mini,izq){
    var resto=0;
    if(mini&&nodos.length>6){resto=nodos.length-5;nodos=nodos.slice(0,5).concat({mas:resto})}
    var k=mini?.62:1,W=mini?150:358,n=nodos.length,por=mini?Math.min(3,n):n<=4?n:Math.min(4,Math.ceil(n/2));
    var ch=mini?42:64,cw=mini?36:58,y0=4+ch,sep=mini?16:30,f=nodos.some(function(o){return o.b});
    var alto=mini?64:f?152:134,filas=[],s='',mg=n>por?(mini?6:14):0,cx=function(i,m){return mg+(W-mg)*(i+.5)/m},yb=y0+sep/2;
    for(var i=0;i<n;i+=por)filas.push(nodos.slice(i,i+por));
    s+='<path class="cable" d="M'+W/2+' '+y0+'V'+yb+'"/>';
    filas.forEach(function(fila,j){
      var y=yb+j*alto,m=j?por:fila.length,fin=cx(fila.length-1,m),borde=mini?2:4;
      if(j)s+='<path class="cable" d="M'+W/2+' '+(y-alto)+'H'+borde+'V'+y+'H'+fin+'"/>';
      else if(fila.length>1)s+='<path class="cable" d="M'+cx(0,m)+' '+y+'H'+fin+'"/>';
      fila.forEach(function(o,q){
        var x=cx(q,m),t=y+sep/2,off=o.e==='espera',g='';
        g+='<path class="cable" d="M'+x+' '+y+'V'+(t+3*k)+'"/>';
        if(o.mas)g+=txt(x,t+44*k,'+'+o.mas,17,700,'fuerte');
        else{
          g+='<path class="casa'+(o.e?' '+o.e:'')+'" stroke-width="'+(mini?1.8:2.4)+'" d="M'+(x-31*k)+' '+(t+26*k)+'L'+x+' '+(t+3*k)+'L'+(x+31*k)+' '+(t+26*k)+'V'+(t+66*k)+'H'+(x-31*k)+'Z"/>';
          if(o.p)g+='<rect class="puerta" x="'+(x-9*k)+'" y="'+(t+42*k)+'" width="'+18*k+'" height="'+24*k+'" rx="2"/>';
          else g+='<g'+(off?' opacity=".45"':'')+'><rect x="'+(x-13*k)+'" y="'+(t+24*k)+'" width="'+26*k+'" height="'+35*k+'" rx="'+4*k+'" fill="'+(off?'#D5DAE0':AMA)+'" stroke="'+AZUL+'" stroke-width="'+(mini?1.4:2)+'"/>'+
            (mini?'':'<rect x="'+(x-8)+'" y="'+(t+29)+'" width="16" height="8" rx="2" fill="'+AZUL+'"/>')+rayo(x,t+(mini?26:48.5),mini?.55:.62,AZUL)+'</g>';
          if(o.e==='ok')g+='<circle cx="'+(x+27)+'" cy="'+(t+62)+'" r="10" fill="#0B6B4F"/><path d="M'+(x+22)+' '+(t+62)+'l4 4 6-8" stroke="#fff" stroke-width="2.4" fill="none"/>';
          if(!mini){var w=(W-mg)/m-4,z=m>3?13:14.5;g+=txt(x,t+86,corto(o.n,w,z),z,700,off?'suave':'fuerte')+txt(x,t+104,o.a,13.5,500,'suave')+txt(x,t+123,o.b,m>3?14:16,800,'fuerte')}
        }
        s+=o.i==null?'<g>'+g+'</g>':'<g role="button" tabindex="0" data-med="'+o.i+'" aria-label="'+esc(o.n+': '+(o.a||'')+'. Ir a sus lecturas')+'"><rect x="'+(x-W/m/2)+'" y="'+t+'" width="'+W/m+'" height="112" fill="transparent"/>'+g+'</g>';
      });
    });
    s+='<rect class="central" x="'+(W/2-cw/2)+'" y="4" width="'+cw+'" height="'+ch+'" rx="'+(mini?7:10)+'"/><rect x="'+(W/2-cw*.34)+'" y="'+(4+ch*.13)+'" width="'+cw*.68+'" height="'+ch*.25+'" rx="3" fill="#fff"/>'+rayo(W/2,4+ch*.69,mini?.72:1.15,AMA);
    if(!mini)central.forEach(function(c,i){s+=txt(W/2+cw/2+10,19+i*17,c,i?13.5:15,i>1?700:i?500:700,i===1?'suave':'fuerte','start')});
    if(!mini)(izq||[]).forEach(function(c,i){s+=txt(W/2-cw/2-10,19+i*17,c,13.5,500,'suave','end')});
    var H=yb+(filas.length-1)*alto+sep/2+(mini?44:f?130:112);
    return '<svg class="instalacion" viewBox="0 0 '+W+' '+H+'" '+(mini?'width="'+W+'" height="'+H+'" aria-hidden="true"':'role="group" aria-label="Dibujo de la instalación"')+'>'+s+'</svg>';
  }
  root.Instalacion={dibujar:dibujar};
})(this);
