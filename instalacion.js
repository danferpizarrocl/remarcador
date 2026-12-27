/* Dibujo de la instalación: la casa con el medidor principal y, aguas abajo, cada remarcador de la casa. */
(function(root){
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
  function rayo(x,y,s,c){return '<path transform="translate('+x+' '+y+') scale('+s+')" d="M3 -12L-7 2H-1L-3 12L7 -2H1Z" fill="'+c+'"/>'}
  function corto(t,ancho,tam){
    var n=Math.floor(ancho/(tam*.57));
    /* Que no se pierda el número: "Remarcador 12" → "Rem. 12" */
    if(t.length>n)t=t.replace(/^Remarcador (?=\d+$)/,'Rem. ').replace(/^Casa interior (?=\d+$)/,'Interior ');
    return t.length>n?t.slice(0,n-1).trim()+'…':t;
  }
  function txt(x,y,t,tam,peso,clase,ancla){return t?'<text x="'+x+'" y="'+y+'" font-size="'+tam+'" font-weight="'+peso+'" class="'+clase+'" text-anchor="'+(ancla||'middle')+'">'+esc(t)+'</text>':''}
  /* Total destacado: roja quien más gastó, azul (marca 'menos') quien menos; izq = borde izquierdo, o null para centrarlo en x. */
  function capsula(x,y,t,z,marca,izq){
    var puntos=t.split('.').length-1,w=(t.length-puntos)*z*.64+puntos*z*.3+16;
    if(izq!=null)x=izq+w/2;
    return '<g class="capsula'+(marca==='menos'?' menos':'')+'"><rect x="'+(x-w/2)+'" y="'+(y-z*.36-10.5)+'" width="'+w+'" height="21" rx="10.5"/>'+txt(x,y,t,z,800,'blanco')+'</g>';
  }
  var AZUL='#12263F',AMA='#FFC83D';

  /* La casa principal, grande y arriba, con el medidor adentro. A la izquierda el total de la boleta; a la derecha, lo que gastó ella (solo si tiene consumo propio). */
  function casaPrincipal(central,o,mini,c){
    var rem=o&&o.i2,off=rem&&o.e==='espera',pa=mini?21:rem?46:54,w=mini?29:60,y=4,r=mini?20:42,h=mini?58:152,b=y+h,k=mini?.4:1,mx=c-(mini?12:24),my=mini?31:74,s='';
    s+='<path class="casa grande" stroke-width="'+(mini?2:3.2)+'" d="M'+(c-w)+' '+(y+r)+'L'+c+' '+y+'L'+(c+w)+' '+(y+r)+'V'+b+'H'+(c-w)+'Z"/>'+
      '<rect class="puerta" x="'+(c+(mini?6:14))+'" y="'+(b-pa)+'" width="'+(mini?11:27)+'" height="'+pa+'" rx="2"/>'+
      '<rect class="central" x="'+(mx-22*k)+'" y="'+my+'" width="'+44*k+'" height="'+52*k+'" rx="'+8*k+'"/><rect x="'+(mx-15*k)+'" y="'+(my+7*k)+'" width="'+30*k+'" height="'+13*k+'" rx="'+3*k+'" fill="#fff"/>'+rayo(mx,my+36*k,.88*k,AMA);
    if(rem&&mini)s+='<rect x="'+(c+6)+'" y="25" width="11" height="13" rx="2" fill="'+AMA+'" stroke="'+AZUL+'" stroke-width="1.4"/>';
    if(mini)return s;
    if(rem)s+='<g'+(off?' opacity=".45"':'')+'><rect x="'+(c+14.5)+'" y="66" width="26" height="35" rx="4" fill="'+AMA+'" stroke="'+AZUL+'" stroke-width="2"/><rect x="'+(c+19.5)+'" y="71" width="16" height="8" rx="2" fill="'+AZUL+'"/>'+rayo(c+27.5,90.5,.62,AZUL)+'</g>'+
      (o.e==='ok'?'<circle cx="'+(c+43)+'" cy="100" r="9" fill="#0B6B4F"/><path d="M'+(c+38.5)+' 100l3.5 3.5 5.5-7" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>':'');
    /* Los totales de la boleta van en un cuadro, aparte de lo que paga cada casa. */
    var yy=36;
    [['Medidor principal',11.8,700,'fuerte',20],['Total consumido',11.5,500,'suave',21],[central[0],14.5,700,'fuerte',16]].concat(central[1]?[['Total a pagar',11.5,500,'suave',21],[central[1],16,800,'fuerte',18]]:[]).forEach(function(l){
      yy+=l[4];s+=txt(12,yy,l[0],l[1],l[2],l[3],'start')});
    s+='<rect class="cuadro" x="2" y="36" width="121" height="'+(yy-26)+'" rx="10"/>';
    if(o)['Casa principal',rem?'su remarcador':'su consumo',o.a,o.b].forEach(function(t,i){s+=i===3&&o.top?capsula(0,117,t,t.length>8?14:16,o.top,c+w+6):txt(c+w+8,58+i*(i>2?19:17),t,i===3?16:13,i===1?500:i===3?800:700,i===1?'suave':'fuerte','start')});
    return rem&&o.i!=null?'<g role="button" tabindex="0" data-med="'+o.i+'" aria-label="'+esc('Casa principal: '+(o.a||'')+'. Ir a sus lecturas')+'">'+s+'</g>':s;
  }

  /* central = [kWh de la boleta, total a pagar]
     nodos = [{n:nombre, a:línea chica, b:línea fuerte, top:'mas' o 'menos' si es el que más o el que menos gastó, e:'ok'|'toca'|'espera', p:casa principal, i2:la casa principal tiene remarcador, i:índice para tocar}] */
  function dibujar(central,nodos,mini){
    var resto=0,pri=nodos.find(function(o){return o.p});
    nodos=nodos.filter(function(o){return o!==pri});
    if(mini&&nodos.length>6){resto=nodos.length-5;nodos=nodos.slice(0,5).concat({mas:resto})}
    var k=mini?.62:1,W=mini?150:358,n=nodos.length,por=mini?Math.min(3,n):n<=4?n:Math.min(4,Math.ceil(n/2));
    var y0=4+(mini?58:152),sep=mini?16:30,f=nodos.some(function(o){return o.b});
    var alto=mini?64:f?152:134,filas=[],s='',mg=n>por?(mini?6:14):0,cx=function(i,m){return mg+(W-mg)*(i+.5)/m},yb=y0+sep/2;
    for(var i=0;i<n;i+=por)filas.push(nodos.slice(i,i+por));
    if(n)s+='<path class="cable" d="M'+W/2+' '+y0+'V'+yb+'"/>';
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
          g+='<g'+(off?' opacity=".45"':'')+'><rect x="'+(x-13*k)+'" y="'+(t+24*k)+'" width="'+26*k+'" height="'+35*k+'" rx="'+4*k+'" fill="'+(off?'#D5DAE0':AMA)+'" stroke="'+AZUL+'" stroke-width="'+(mini?1.4:2)+'"/>'+
            (mini?'':'<rect x="'+(x-8)+'" y="'+(t+29)+'" width="16" height="8" rx="2" fill="'+AZUL+'"/>')+rayo(x,t+(mini?26:48.5),mini?.55:.62,AZUL)+'</g>';
          if(o.e==='ok')g+='<circle cx="'+(x+27)+'" cy="'+(t+62)+'" r="10" fill="#0B6B4F"/><path d="M'+(x+22)+' '+(t+62)+'l4 4 6-8" stroke="#fff" stroke-width="2.4" fill="none"/>';
          if(!mini){var w=(W-mg)/m-4,z=m>3?13:14.5;g+=txt(x,t+86,corto(o.n,w,z),z,700,off?'suave':'fuerte')+txt(x,t+104,o.a,13.5,500,'suave')+(o.top?capsula(x,t+125,o.b,m>3?14:16,o.top):txt(x,t+123,o.b,m>3?14:16,800,'fuerte'))}
        }
        s+=o.i==null?'<g>'+g+'</g>':'<g role="button" tabindex="0" data-med="'+o.i+'" aria-label="'+esc(o.n+': '+(o.a||'')+'. Ir a sus lecturas')+'"><rect x="'+(x-W/m/2)+'" y="'+t+'" width="'+W/m+'" height="112" fill="transparent"/>'+g+'</g>';
      });
    });
    s+=casaPrincipal(central,pri,mini,mini?W/2:195);
    var H=n?yb+(filas.length-1)*alto+sep/2+(mini?44:f?130:112):y0+6;
    return '<svg class="instalacion" viewBox="0 0 '+W+' '+H+'" '+(mini?'width="'+W+'" height="'+H+'" aria-hidden="true"':'role="group" aria-label="Dibujo de la instalación"')+'>'+s+'</svg>';
  }
  root.Instalacion={dibujar:dibujar};
})(this);
