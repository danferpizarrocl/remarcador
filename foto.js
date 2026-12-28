/* Lee la boleta desde una foto (OCR). Todo ocurre en el celular: la foto no se envía ni se guarda. */
(function(root){
  var ANCHO=2600,ANCHO_VISTA=2000,lector=null,avance=null;

  function cargarScript(){
    if(root.Tesseract)return Promise.resolve();
    return new Promise(function(ok,mal){
      var s=document.createElement('script');s.src='vendor/ocr/tesseract.js';s.onload=ok;
      s.onerror=function(){s.remove();mal(new Error('ocr'))};document.head.appendChild(s);
    });
  }
  function preparar(){
    if(lector)return lector;
    var base=new URL('vendor/ocr/',document.baseURI).href;
    lector=cargarScript().then(function(){
      return Tesseract.createWorker('spa',1,{workerPath:base+'worker.js',corePath:base,langPath:base.replace(/\/$/,''),workerBlobURL:false,cacheMethod:'none',
        logger:function(m){if(avance&&m.status==='recognizing text')avance(Math.round(m.progress*100))},errorHandler:function(){}});
    }).then(function(w){return w.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'}).then(function(){return w})});
    lector.catch(function(){lector=null});
    return lector;
  }

  /* Deja la foto en gris y borra sombras: cada punto se compara con el brillo del papel a su alrededor. */
  function limpiar(img){
    var c=img,w=c.width,h=c.height,x=c.getContext('2d',{willReadFrequently:true});
    var d=x.getImageData(0,0,w,h),p=d.data,n=w*h,g=new Uint8Array(n),i,j;
    for(i=0,j=0;i<n;i++,j+=4)g[i]=(p[j]*77+p[j+1]*150+p[j+2]*29)>>8;
    /* Brillo del papel: percentil alto de cada cuadro, interpolado. */
    var q=Math.round(w/40),bw=Math.ceil(w/q),bh=Math.ceil(h/q),f=new Float32Array(bw*bh),a,b,yy,xx;
    for(b=0;b<bh;b++)for(a=0;a<bw;a++){
      var his=new Uint32Array(256),t=0;
      for(yy=b*q;yy<Math.min(h,(b+1)*q);yy+=2)for(xx=a*q;xx<Math.min(w,(a+1)*q);xx+=2){his[g[yy*w+xx]]++;t++}
      var ac=0,v=255;while(v>0&&(ac+=his[v])<t*.15)v--;
      f[b*bw+a]=Math.max(v,40);
    }
    for(yy=0;yy<h;yy++){
      var fy=Math.min(Math.max(yy/q-.5,0),bh-1),b0=Math.floor(fy),b1=Math.min(b0+1,bh-1),ty=fy-b0;
      for(xx=0;xx<w;xx++){
        var fx=Math.min(Math.max(xx/q-.5,0),bw-1),a0=Math.floor(fx),a1=Math.min(a0+1,bw-1),tx=fx-a0;
        var pap=(f[b0*bw+a0]*(1-tx)+f[b0*bw+a1]*tx)*(1-ty)+(f[b1*bw+a0]*(1-tx)+f[b1*bw+a1]*tx)*ty;
        i=yy*w+xx;var r=Math.min(1,g[i]/pap);r=Math.max(0,Math.min(1,(r-.35)/.5));
        p[i*4]=p[i*4+1]=p[i*4+2]=r*255;
      }
    }
    x.putImageData(d,0,0);return c;
  }

  function lienzo(img){
    var e=Math.min(ANCHO/Math.max(img.width,img.height*.6),3),c=document.createElement('canvas');
    c.width=Math.round(img.width*e);c.height=Math.round(img.height*e);
    var x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(img,0,0,c.width,c.height);
    c.escala=e;return c;
  }
  /* Endereza la foto por franjas verticales y se acerca a la zona del detalle. */
  function enderezar(img,e,g,z,ancho){
    var A=ancho||ANCHO,esc=A/z.w,c=document.createElement('canvas'),paso=4;
    c.width=A;c.height=Math.round(Math.min(z.h*esc,A*(ancho?2.2:1.6)));
    var alto=c.height/esc,x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';
    for(var i=0;i<c.width;i+=paso){
      var sx=z.x+i/esc,f=1+g.k*sx;
      x.drawImage(img,sx/e,(f*z.y+g.m0*sx)/e,paso/esc/e,f*alto/e,i,0,paso+.5,c.height);
    }
    return c;
  }

  function mediana(v){v=v.slice().sort(function(a,b){return a-b});return v.length?v[v.length>>1]:0}

  /* Palabras del OCR → trozos {str,x,y} con la inclinación de la foto corregida (y hacia arriba, como en el PDF). */
  function trozos(bloques){
    var ls=[];
    (bloques||[]).forEach(function(b){b.paragraphs.forEach(function(p){p.lines.forEach(function(l){ls.push(l)})})});
    var alto=mediana([].concat.apply([],ls.map(function(l){return l.words.filter(function(w){return w.text.length>2}).map(function(w){return w.bbox.y1-w.bbox.y0})})))||20;
    var pts=ls.filter(function(l){return l.words.length>1&&l.baseline.x1-l.baseline.x0>alto*8}).map(function(l){
      var b=l.baseline;return {y:(b.y0+b.y1)/2,m:(b.y1-b.y0)/(b.x1-b.x0),p:b.x1-b.x0}});
    var med=mediana(pts.map(function(p){return p.m}));
    pts=pts.filter(function(p){return Math.abs(p.m-med)<.04});
    /* Por la perspectiva, la inclinación cambia con la altura: se ajusta una recta m(y). */
    var s=0,sy=0,sm=0,syy=0,sym=0;pts.forEach(function(p){s+=p.p;sy+=p.p*p.y;sm+=p.p*p.m;syy+=p.p*p.y*p.y;sym+=p.p*p.y*p.m});
    var det=s*syy-sy*sy,k=pts.length>5&&det>0?(s*sym-sy*sm)/det:0,m0=s?(sm-k*sy)/s:0,out=[];
    ls.forEach(function(l){
      var u=null;
      /* rec = dónde queda la palabra en la foto enderezada */
      function sumarCaja(b){
        var y=(b.y0+b.y1)/2,h=(b.y1-b.y0)/2,r=(y-m0*b.x0)/(1+k*b.x0);
        [['caja',b.y0,b.y1],['rec',r-h,r+h]].forEach(function(q){
          var c=u[q[0]];
          u[q[0]]=c?{x0:c.x0,y0:Math.min(c.y0,q[1]),x1:b.x1,y1:Math.max(c.y1,q[2])}:{x0:b.x0,y0:q[1],x1:b.x1,y1:q[2]};
        });
      }
      l.words.forEach(function(w){
        var b=w.bbox,y=(b.y0+b.y1)/2;
        if(!w.text.trim())return;
        if(u&&b.x0-u.fin<alto*1.3){u.str+=' '+w.text;u.fin=b.x1}
        else{if(u)out.push(u);u={str:w.text,x:b.x0,y:-(y-(m0+k*y)*b.x0),fin:b.x1}}
        sumarCaja(b);
      });
      if(u)out.push(u);
    });
    out.forEach(function(o){o.caja.rec=o.rec});
    return {items:out,tol:alto*.6,alto:alto,k:k,m0:m0};
  }

  function abrir(archivo){
    return new Promise(function(ok,mal){
      var i=new Image(),u=URL.createObjectURL(archivo);
      i.onload=function(){ok(i);setTimeout(function(){URL.revokeObjectURL(u)},5000)};
      i.onerror=function(){URL.revokeObjectURL(u);mal({aviso:'No se pudo abrir esa imagen. Prueba con otra foto.'})};
      i.src=u;
    });
  }

  /* Si todo cuadra, los montos están bien leídos. */
  function cuadra(b){return !!b&&b.elec!=null&&b.total!=null&&b.kwh!=null&&b.total-b.elec===Calc.sumarDetalle(b)}
  function puntos(b){
    if(!b)return -1;
    return (cuadra(b)?100:0)+['kwh','elec','total'].filter(function(k){return b[k]!=null}).length*2+Object.keys(b.cargos).length+(b.otros.length?1:0);
  }

  function leer(archivo,progreso){
    var img,w,base,t,b,g,z,segunda=false;
    function pasada(c){
      return w.recognize(limpiar(c),{},{blocks:true,text:false}).then(function(r){
        t=trozos(r.data.blocks);var b=Boleta.interpretar([t.items],{ocr:true,tol:t.tol});if(b)b.ocr=true;return b;
      });
    }
    /* La foto tal como es (sin limpiar), pero derecha, para compararla con lo leído. */
    function vistas(){
      try{
        var toda={x:0,y:0,w:base.width,h:base.height},f=ANCHO_VISTA/base.width;
        Object.keys(b.donde).forEach(function(k){
          var d=b.donde[k];
          d.l=d.l.map(function(l){return l.map(function(c){return d.p?c:{x0:c.rec.x0*f,y0:c.rec.y0*f,x1:c.rec.x1*f,y1:c.rec.y1*f}})});
        });
        b.vistas=[enderezar(img,base.escala,g,toda,ANCHO_VISTA)];
        if(segunda)b.vistas.push(enderezar(img,base.escala,g,z));
      }catch(e){b.vistas=[];b.donde={}}
      return b;
    }
    progreso(null);
    return abrir(archivo).then(function(i){
      img=i;
      return preparar().catch(function(){throw {aviso:'No se pudo cargar el lector de fotos. La primera vez necesita internet.'}});
    }).then(function(l){
      w=l;base=lienzo(img);avance=function(p){progreso(Math.round(p/2))};
      return pasada(base);
    }).then(function(uno){
      b=uno;
      g=t;z=t.items.length>5&&!cuadra(b)&&Boleta.zona(t.items,t.alto,base.width,base.height);
      if(!z)return;
      avance=function(p){progreso(50+Math.round(p/2))};
      return pasada(enderezar(img,base.escala,t,z)).then(function(dos){
        if(puntos(dos)<puntos(b))return;
        segunda=true;
        if(dos)Object.keys(dos.donde).forEach(function(k){dos.donde[k].p=1});
        if(b&&dos&&!dos.mes){dos.mes=b.mes;dos.periodo=b.periodo;if(b.donde.mes)dos.donde.mes=b.donde.mes}
        if(b&&dos&&!dos.medidor&&b.medidor){dos.medidor=b.medidor;if(b.donde.medidor)dos.donde.medidor=b.donde.medidor}
        if(b&&dos&&!dos.cliente&&b.cliente){dos.cliente=b.cliente;if(b.donde.cliente)dos.donde.cliente=b.donde.cliente}
        if(b&&dos&&dos.kwh==null){dos.kwh=b.kwh;if(b.donde.kwh)dos.donde.kwh=b.donde.kwh}
        b=dos;
      });
    }).then(function(){
      if(!b||(b.elec==null&&b.total==null))throw {aviso:'No pude leer los montos. Acércate más al "Detalle de mi cuenta", con buena luz.'};
      return vistas();
    }).catch(function(e){throw e&&e.aviso?e:{aviso:'No se pudo leer la foto. Inténtalo de nuevo o llena los datos a mano.'}})
      .finally(function(){avance=null});
  }
  /* ---------- Foto de un remarcador ---------- */
  function reducir(img,lado){
    var e=Math.min(1,lado/Math.max(img.width,img.height)),c=document.createElement('canvas');
    c.width=Math.round(img.width*e);c.height=Math.round(img.height*e);
    var x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(img,0,0,c.width,c.height);return c;
  }
  function negativo(c){
    var n=reducir(c,1e5),x=n.getContext('2d'),d=x.getImageData(0,0,n.width,n.height),p=d.data;
    for(var i=0;i<p.length;i+=4){p[i]=255-p[i];p[i+1]=255-p[i+1];p[i+2]=255-p[i+2]}
    x.putImageData(d,0,0);return n;
  }
  /* Números seguidos de cada renglón, aunque cada cifra venga en su propia ventanita. */
  function cifras(bloques){
    var r=[];
    (bloques||[]).forEach(function(b){b.paragraphs.forEach(function(p){p.lines.forEach(function(l){
      var u=null;
      l.words.forEach(function(w){
        var t=w.text.replace(/[.,:;|'\-]/g,''),h=w.bbox.y1-w.bbox.y0;
        if(!/^\d+$/.test(t)){u=null;return}
        if(u&&w.bbox.x0-u.fin<h*1.6){u.t+=t;u.fin=w.bbox.x1;u.c=Math.min(u.c,w.confidence)}
        else{u={t:t,fin:w.bbox.x1,h:h,c:w.confidence};r.push(u)}
      });
    })})});
    return r.filter(function(u){return u.t.length>2&&u.c>20});
  }
  /* Devuelve la foto reducida y los números que se alcanzan a leer. Nunca falla por no leer: en ese caso la lista va vacía. */
  function numeros(archivo,progreso){
    var c,g;progreso(null);
    return abrir(archivo).then(function(i){c=reducir(i,1600);g=reducir(i,2400);return preparar()}).then(function(w){
      var l=[],vs=[function(){return limpiar(reducir(g,1e5))},function(){return limpiar(negativo(g))}],p=w.setParameters({tessedit_pageseg_mode:'11'});
      vs.forEach(function(v,k){p=p.then(function(){avance=function(x){progreso(Math.round((k*100+x)/vs.length))};return w.recognize(v(),{},{blocks:true,text:false})}).then(function(r){l=l.concat(cifras(r.data.blocks))})});
      return p.finally(function(){avance=null;return w.setParameters({tessedit_pageseg_mode:'6'})}).then(function(){return l});
    }).catch(function(e){if(!c)throw e;return []}).then(function(l){return {foto:c,lista:l}});
  }
  /* De los números leídos, cuál es la lectura y cuál el N° de medidor. La lectura debe calzar con la anterior y lo que
     consumió la casa; las últimas cifras pueden ser decimales. Sin lectura anterior no hay cómo distinguirlas: no se propone. */
  function elegir(lista,o){
    var r={lectura:null,serie:null},mejor=-1,grande=Math.max.apply(0,lista.map(function(u){return u.t.length>3?u.h:0}).concat(0));
    lista.forEach(function(u){
      if(o.serie&&u.t.replace(/^0+/,'')===String(o.serie).replace(/^0+/,''))return;
      /* La letra chica de la carátula no es la lectura. */
      if(o.anterior==null||u.t.length>8||u.h<grande*.8)return;
      for(var q=0;q<3&&u.t.length-q>2;q++){
        var v=+u.t.slice(0,u.t.length-q),p=u.c+u.h-q*8;
        if(v>=o.anterior&&v<=o.anterior+o.tope&&p>mejor){mejor=p;r.lectura=v;r.de=u}
      }
    });
    var s=lista.filter(function(u){return u.t.length>5&&u.t.length<13&&(!r.de||u.t!==r.de.t)}).sort(function(a,b){return b.c-a.c});
    if(o.serie){var y=s.find(function(u){return u.t.replace(/^0+/,'')===String(o.serie).replace(/^0+/,'')});if(y)s=[y]}
    if(s[0])r.serie=s[0].t;
    delete r.de;return r;
  }
  root.Foto={leer:leer,numeros:numeros,elegir:elegir};
})(window);
