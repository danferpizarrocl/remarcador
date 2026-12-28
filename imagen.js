/* Dibuja las imágenes para compartir. Siempre en claro, para que se lean igual en cualquier WhatsApp. */
(function(root){
  var W=1080,M=64,AZUL='#12263F',GRIS='#56657A',LINEA='#D9D6CA',F='system-ui,Roboto,sans-serif';
  var icono=new Image();icono.src='icon-512.png';
  /* El plano llega como el mismo SVG de la pantalla; aquí se le dan los colores claros. */
  var CLARO='.cable{stroke:#12263F;stroke-width:2.6;fill:none;stroke-linecap:round;stroke-linejoin:round}.casa{stroke:#12263F;fill:#fff;stroke-linejoin:round}.grande{fill:#FFF1CC}.puerta{fill:#12263F}.central{fill:#12263F;stroke:#12263F;stroke-width:1.6}.cuadro{fill:none;stroke:#C4190C;stroke-width:2.4}text{font-family:system-ui,Roboto,sans-serif}.fuerte{fill:#12263F}.suave{fill:#56657A}.capsula rect{fill:#C4190C}.capsula.menos rect{fill:#1557C0}.blanco{fill:#fff}';
  function preparar(svg){
    var p=new Image(),v=svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/),alto=Math.round(900*v[2]/v[1]);
    p.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="900" height="'+alto+'" ').replace('>','><style>'+CLARO+'</style>'));
    return Promise.all([p.decode(),icono.decode().catch(function(){})]).then(function(){return {img:p,alto:alto}});
  }
  /* Datos del cliente en la franja, entre el título y el ícono. Van completos: se achica la letra y, si no basta, sigue en otra línea. */
  function cliente(x,ds){
    var max=400,der=W-216,ls=[];
    ds.forEach(function(t,i){
      var peso=i||/^Cliente N/.test(t)?500:700,tam=30,ancho=function(s){x.font=peso+' '+tam+'px '+F;return x.measureText(s).width};
      while(tam>22&&ancho(t)>max)tam--;
      t.split(/\s+/).reduce(function(u,p,k,ps){
        var s=u?u+' '+p:p;
        if(u&&ancho(s)>max){ls.push({t:u,tam:tam,peso:peso});s=p}
        if(k===ps.length-1)ls.push({t:s,tam:tam,peso:peso});
        return s;
      },'');
    });
    var alto=ls.reduce(function(s,l){return s+l.tam*1.3},0),k=Math.min(1,174/alto),y=95-alto*k/2;
    ls.forEach(function(l){
      var tam=l.tam*k;x.font=l.peso+' '+tam+'px '+F;tam*=Math.min(1,max/x.measureText(l.t).width);
      y+=l.tam*k*1.3;texto(x,l.t,der,y-l.tam*k*.34,tam,l.peso,AZUL,0,'right');
    });
  }
  function lienzo(alto,nombreApp,titulo,mes){
    var c=document.createElement('canvas');c.width=W;c.height=alto;
    var x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,W,alto);
    x.fillStyle='#FFC83D';x.fillRect(0,0,W,190);
    nombre(x,titulo,88,56,800,W-2*M-140);
    texto(x,mes,M,148,38,500,AZUL);
    if(icono.naturalWidth)x.drawImage(icono,W-204,5,180,180);
    texto(x,nombreApp,W/2,alto-34,28,500,GRIS,0,'center');
    return {c:c,x:x};
  }
  function texto(x,t,px,py,tam,peso,color,max,alinea){
    x.font=peso+' '+tam+'px '+F;x.fillStyle=color;x.textAlign=alinea||'left';
    if(max&&x.measureText(t).width>max){
      while(t&&x.measureText(t+'…').width>max)t=t.slice(0,-1);
      t=t.trim()+'…';
    }
    x.fillText(t,px,py);
  }
  /* Los nombres siempre van completos: si no caben, se achica la letra. */
  function nombre(x,t,py,tam,peso,max){
    x.font=peso+' '+tam+'px '+F;
    texto(x,t,M,py,Math.floor(Math.min(tam,tam*max/x.measureText(t).width)),peso,AZUL);
  }
  function fila(x,y,izq,der,tam,fuerte){
    texto(x,izq,M,y,tam,fuerte?700:400,fuerte?AZUL:GRIS,620);
    texto(x,der,W-M,y,tam,700,AZUL,0,'right');
  }
  /* Total a la derecha; en cápsula roja el de quien más gastó y en azul el de quien menos. */
  function monto(x,t,y,tam,top){
    var pad=tam*.4,alto=tam*1.24;
    if(top){
      x.font='800 '+tam+'px '+F;var w=x.measureText(t).width+2*pad;
      x.fillStyle=top==='menos'?'#1557C0':'#C4190C';x.beginPath();x.roundRect(W-M-w,y-tam*.36-alto/2,w,alto,alto/2);x.fill();
    }
    texto(x,t,W-M-(top?pad:0),y,tam,800,top?'#fff':AZUL,0,'right');
  }
  /* El que más paga del mes; ninguno si hay uno solo o si empatan. */
  function mayor(r){
    var P=Calc.pesos,o=r.medidores.slice().sort(function(a,b){return b.total-a.total});
    return o.length>1&&P(o[0].total)!==P(o[1].total)?o[0]:null;
  }
  /* El que menos paga; solo cuando hay 3 o más para comparar, y ninguno si empatan. */
  function menor(r){
    var P=Calc.pesos,o=r.medidores.slice().sort(function(a,b){return a.total-b.total});
    return o.length>2&&P(o[0].total)!==P(o[1].total)?o[0]:null;
  }
  function marca(r,o){return o===mayor(r)?'mas':o===menor(r)?'menos':''}
  function linea(x,y){x.fillStyle=LINEA;x.fillRect(M,y,W-2*M,2)}

  function general(d,r,nombreApp,mes,periodo,plano,titular){
    var P=Calc.pesos,K=Calc.kwh,n=r.medidores.length,dp=plano.alto+50,dy=periodo?54:0,alto=dp+190+300+dy+n*216+250;
    var l=lienzo(alto,nombreApp,'Cuenta de luz',mes),x=l.x,y=258+dp;
    if(titular&&titular.length)cliente(x,titular);
    x.drawImage(plano.img,90,216,900,plano.alto);linea(x,190+dp);
    fila(x,y,'Total de la boleta',P(d.total),40,true);
    if(periodo)fila(x,y+60,'Período',periodo,36);
    y+=dy;
    fila(x,y+60,'Consumo de la boleta',K(d.kwh)+' kWh',36);
    fila(x,y+114,'Costo por kWh',P(r.costoKwh,2),36);
    fila(x,y+168,'Servicios comunes (cada uno)',P(r.comunesCadaUno),36);
    y=490+dp+dy;
    r.medidores.forEach(function(o){
      linea(x,y);
      nombre(x,o.nombre,y+72,44,700,600);
      monto(x,P(o.total),y+76,54,marca(r,o));
      texto(x,(o.principal?'Resto de la boleta  =  ':'Lectura '+K(o.anterior)+' → '+K(o.actual)+'  =  ')+K(o.consumo)+' kWh'+(o.extra?(o.extra<0?'  −  '+K(-o.extra)+(o.principal?' repartidos':' descontados'):'  +  '+K(o.extra)+' repartidos'):''),M,y+126,32,400,GRIS,W-2*M);
      texto(x,'Consumo '+P(o.pagoKwh)+'  +  servicios comunes '+P(o.comunes),M,y+174,32,400,GRIS,W-2*M);
      y+=216;
    });
    linea(x,y);
    fila(x,y+66,d.principal?'Total repartido':'Total remarcadores',P(r.totalRemarcadores),42,true);
    var e=estado(r);
    texto(x,e.texto,M,y+124,34,600,e.ok?'#0B6B4F':'#B3261E',W-2*M);
    return l.c;
  }
  function filaExtra(o){
    var K=Calc.kwh;
    return !o.extra?[]:o.extra<0?[[o.principal?'Repartido':'Descuento','−'+K(-o.extra)+' kWh']]:[['Parte de kWh faltantes','+'+K(o.extra)+' kWh']];
  }
  function individual(d,r,o,nombreApp,mes,periodo){
    var P=Calc.pesos,K=Calc.kwh,l=lienzo(970+(o.extra?76:0)-(o.principal?152:0)+(periodo?76:0),nombreApp,o.nombre,mes),x=l.x,y=266;
    (periodo?[['Período',periodo]]:[]).concat(o.principal?[]:[['Lectura anterior',K(o.anterior)],['Lectura actual',K(o.actual)]],[['Consumo',K(o.consumo)+' kWh']],
     filaExtra(o),[['Costo por kWh',P(r.costoKwh,2)],
     ['Pago por consumo',P(o.pagoKwh)],['Servicios comunes',P(o.comunes)]]).forEach(function(f){fila(x,y,f[0],f[1],42);y+=76});
    linea(x,y-18);
    var top=marca(r,o),tam=112;x.font='800 '+tam+'px '+F;
    tam=Math.floor(Math.min(tam,tam*(top?520:600)/x.measureText(P(o.total)).width));
    texto(x,'Total del mes',M,y+116,44,700,AZUL);
    monto(x,P(o.total),y+116,tam,top);
    return l.c;
  }
  function estado(r){
    if(r.faltaPesos===0&&r.faltaKwh===0)return {ok:true,texto:'Cuadra con la boleta: OK 👍'};
    var p=[],P=Calc.pesos,K=Calc.kwh,falta=r.faltaPesos||r.faltaKwh;
    if(r.faltaPesos)p.push(P(Math.abs(r.faltaPesos)));
    if(r.faltaKwh)p.push(K(Math.abs(r.faltaKwh))+' kWh');
    return {ok:false,texto:(falta>0?'Faltan ':'Sobran ')+p.join(' y ')+' respecto de la boleta'};
  }
  root.Imagen={preparar:preparar,general:general,individual:individual,estado:estado,mayor:mayor,menor:menor,filaExtra:filaExtra,marca:marca};
})(this);
