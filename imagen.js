/* Dibuja las imágenes para compartir. Siempre en claro, para que se lean igual en cualquier WhatsApp. */
(function(root){
  var W=1080,M=64,AZUL='#12263F',GRIS='#56657A',LINEA='#D9D6CA',F='system-ui,Roboto,sans-serif';
  var icono=new Image();icono.src='icon-512.png';
  /* El plano llega como el mismo SVG de la pantalla; aquí se le dan los colores claros. */
  var CLARO='.cable{stroke:#12263F;stroke-width:2.6;fill:none;stroke-linecap:round;stroke-linejoin:round}.casa{stroke:#12263F;fill:#fff;stroke-linejoin:round}.grande{fill:#FFF1CC}.puerta{fill:#12263F}.central{fill:#12263F;stroke:#12263F;stroke-width:1.6}.cuadro{fill:none;stroke:#C4190C;stroke-width:2.4}text{font-family:system-ui,Roboto,sans-serif}.fuerte{fill:#12263F}.suave{fill:#56657A}';
  function preparar(svg){
    var p=new Image(),v=svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/),alto=Math.round(900*v[2]/v[1]);
    p.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="900" height="'+alto+'" ').replace('>','><style>'+CLARO+'</style>'));
    return Promise.all([p.decode(),icono.decode().catch(function(){})]).then(function(){return {img:p,alto:alto}});
  }
  function lienzo(alto,nombreApp,titulo,mes){
    var c=document.createElement('canvas');c.width=W;c.height=alto;
    var x=c.getContext('2d');
    x.fillStyle='#fff';x.fillRect(0,0,W,alto);
    x.fillStyle='#FFC83D';x.fillRect(0,0,W,190);
    texto(x,titulo,M,88,56,800,AZUL,W-2*M-140);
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
  function fila(x,y,izq,der,tam,fuerte){
    texto(x,izq,M,y,tam,fuerte?700:400,fuerte?AZUL:GRIS,620);
    texto(x,der,W-M,y,tam,700,AZUL,0,'right');
  }
  function linea(x,y){x.fillStyle=LINEA;x.fillRect(M,y,W-2*M,2)}

  function general(d,r,nombreApp,mes,periodo,plano){
    var P=Calc.pesos,K=Calc.kwh,n=r.medidores.length,dp=plano.alto+50,dy=periodo?54:0,alto=dp+190+300+dy+n*216+250;
    var l=lienzo(alto,nombreApp,'Cuenta de luz',mes),x=l.x,y=258+dp;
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
      texto(x,o.nombre,M,y+72,44,700,AZUL,600);
      texto(x,P(o.total),W-M,y+76,54,800,AZUL,0,'right');
      texto(x,(o.principal?'Resto de la boleta  =  ':'Lectura '+K(o.anterior)+' → '+K(o.actual)+'  =  ')+K(o.consumo)+' kWh'+(o.extra?'  +  '+K(o.extra)+' repartidos':''),M,y+126,32,400,GRIS,W-2*M);
      texto(x,'Consumo '+P(o.pagoKwh)+'  +  servicios comunes '+P(o.comunes),M,y+174,32,400,GRIS,W-2*M);
      y+=216;
    });
    linea(x,y);
    fila(x,y+66,d.principal?'Total repartido':'Total remarcadores',P(r.totalRemarcadores),42,true);
    var e=estado(r);
    texto(x,e.texto,M,y+124,34,600,e.ok?'#0B6B4F':'#B3261E',W-2*M);
    return l.c;
  }
  function individual(d,r,o,nombreApp,mes,periodo){
    var P=Calc.pesos,K=Calc.kwh,l=lienzo(970+(o.extra?76:0)-(o.principal?152:0)+(periodo?76:0),nombreApp,o.nombre,mes),x=l.x,y=266;
    (periodo?[['Período',periodo]]:[]).concat(o.principal?[]:[['Lectura anterior',K(o.anterior)],['Lectura actual',K(o.actual)]],[['Consumo',K(o.consumo)+' kWh']],
     o.extra?[['Parte de kWh faltantes','+'+K(o.extra)+' kWh']]:[],[['Costo por kWh',P(r.costoKwh,2)],
     ['Pago por consumo',P(o.pagoKwh)],['Servicios comunes',P(o.comunes)]]).forEach(function(f){fila(x,y,f[0],f[1],42);y+=76});
    linea(x,y-18);
    var tam=112;x.font='800 '+tam+'px '+F;
    tam=Math.floor(Math.min(tam,tam*600/x.measureText(P(o.total)).width));
    texto(x,'Total del mes',M,y+116,44,700,AZUL);
    texto(x,P(o.total),W-M,y+116,tam,800,AZUL,0,'right');
    return l.c;
  }
  function estado(r){
    if(r.faltaPesos===0&&r.faltaKwh===0)return {ok:true,texto:'Cuadra con la boleta: OK 👍'};
    var p=[],P=Calc.pesos,K=Calc.kwh,falta=r.faltaPesos||r.faltaKwh;
    if(r.faltaPesos)p.push(P(Math.abs(r.faltaPesos)));
    if(r.faltaKwh)p.push(K(Math.abs(r.faltaKwh))+' kWh');
    return {ok:false,texto:(falta>0?'Faltan ':'Sobran ')+p.join(' y ')+' respecto de la boleta'};
  }
  root.Imagen={preparar:preparar,general:general,individual:individual,estado:estado};
})(this);
