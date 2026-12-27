/* Boleta guardada mientras se cierra el mes, y PDF para compartir. Todo ocurre en el dispositivo. */
(function(root){
  /* ---------- Boleta temporal (IndexedDB, porque un archivo no cabe en localStorage) ---------- */
  var base=null;
  function abrir(){
    return base||(base=new Promise(function(si,no){
      var q=indexedDB.open('remarcador',1);
      q.onupgradeneeded=function(){q.result.createObjectStore('boletas')};
      q.onsuccess=function(){si(q.result)};q.onerror=function(){base=null;no(q.error)};
    }));
  }
  function pedir(modo,hacer){
    return abrir().then(function(b){return new Promise(function(si,no){
      var t=b.transaction('boletas',modo),q=hacer(t.objectStore('boletas'));
      t.oncomplete=function(){si(q&&q.result)};t.onerror=t.onabort=function(){no(t.error)};
    })});
  }
  var Boletas={
    poner:function(clave,b){return pedir('readwrite',function(s){return s.put(b,clave)})},
    traer:function(clave){return pedir('readonly',function(s){return s.get(clave)}).catch(function(){return null})},
    borrar:function(claves){return pedir('readwrite',function(s){claves.forEach(function(c){s.delete(c)})}).catch(function(){})},
    /* Quita las que quedaron sin casa. */
    limpiar:function(validas){
      return pedir('readonly',function(s){return s.getAllKeys()}).then(function(k){
        k=k.filter(function(c){return validas.indexOf(c)<0});if(k.length)return Boletas.borrar(k)}).catch(function(){});
    }
  };

  /* ---------- PDF ---------- */
  var lib=null;
  function cargar(){
    return lib||(lib=new Promise(function(si,no){
      var s=document.createElement('script');s.src='vendor/pdf-lib.min.js';
      s.onload=function(){si(root.PDFLib)};s.onerror=function(){lib=null;s.remove();no(new Error('pdf-lib'))};
      document.head.appendChild(s);
    }));
  }
  function bytes(c,tipo){return new Promise(function(si){c.toBlob(function(b){b.arrayBuffer().then(si)},tipo,.88)})}
  function hoja(doc,img){var a=612,h=a*img.height/img.width;doc.addPage([a,h]).drawImage(img,{x:0,y:0,width:a,height:h})}
  function foto(b){
    return createImageBitmap(new Blob([b.datos],{type:b.tipo})).then(function(m){
      var k=Math.min(1,2200/Math.max(m.width,m.height)),c=document.createElement('canvas');
      c.width=Math.round(m.width*k);c.height=Math.round(m.height*k);c.getContext('2d').drawImage(m,0,0,c.width,c.height);return c});
  }
  /* Un PDF protegido no se puede copiar tal cual: se dibuja cada página. */
  function dibujadas(datos){
    return import('./vendor/pdf.js').then(function(j){
      j.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.js',document.baseURI).href;
      return j.getDocument({data:new Uint8Array(datos.slice(0)),isEvalSupported:false,verbosity:0}).promise;
    }).then(function(d){
      var r=[],p=Promise.resolve();
      for(var i=1;i<=d.numPages;i++)(function(i){p=p.then(function(){return d.getPage(i)}).then(function(g){
        var v=g.getViewport({scale:1}),c=document.createElement('canvas');v=g.getViewport({scale:2000/Math.max(v.width,v.height)});
        c.width=v.width;c.height=v.height;r.push(c);return g.render({canvasContext:c.getContext('2d'),viewport:v}).promise})})(i);
      return p.then(function(){d.destroy();return r});
    });
  }
  function agregarFotos(doc,cs){
    return cs.reduce(function(p,c){return p.then(function(){return bytes(c,'image/jpeg')}).then(function(b){return doc.embedJpg(b)}).then(function(i){hoja(doc,i)})},Promise.resolve());
  }
  /* c = detalle ya dibujado; boleta = {tipo,datos} o null. */
  function pdf(c,boleta,titulo){
    return cargar().then(function(L){return L.PDFDocument.create().then(function(doc){
      doc.setTitle(titulo);
      return bytes(c,'image/png').then(function(b){return doc.embedPng(b)}).then(function(i){
        hoja(doc,i);
        if(!boleta)return;
        if(boleta.tipo!=='application/pdf')return foto(boleta).then(function(f){return agregarFotos(doc,[f])});
        return L.PDFDocument.load(boleta.datos).then(function(o){return doc.copyPages(o,o.getPageIndices())}).then(function(ps){ps.forEach(function(p){doc.addPage(p)})},
          function(){return dibujadas(boleta.datos).then(function(cs){return agregarFotos(doc,cs)})});
      }).then(function(){return doc.save()});
    })});
  }
  root.Boletas=Boletas;root.Compartir={pdf:pdf};
})(this);
