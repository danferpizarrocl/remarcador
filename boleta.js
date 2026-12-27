/* Lee la boleta de luz (formato CGE) desde un PDF. Todo ocurre en el celular: el archivo no se envía ni se guarda. */
(function(root){
  function plano(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
  /* Monto al final de la línea: "$ 1.077", "$ - 5.204", "$ -5.133" */
  function separar(l){
    var m=l.match(/^(.*?)\s*\$?\s*(-?)\s*\$?\s*(\d{1,3}(?:\.\d{3})+|\d+)$/);
    if(!m||l.indexOf('$')<0)return null;
    return {nombre:m[1].replace(/\$/g,'').trim(),monto:Number(m[3].replace(/\./g,'')),resta:m[2]==='-'};
  }
  /* Une en líneas los textos que están a la misma altura, de arriba hacia abajo. */
  function lineas(items){
    var ls=[];
    items.filter(function(i){return i.str.trim()}).sort(function(a,b){return b.y-a.y}).forEach(function(i){
      var u=ls[ls.length-1];
      if(u&&Math.abs(u.y-i.y)<=3)u.it.push(i);else ls.push({y:i.y,it:[i]});
    });
    return ls.map(function(l){return l.it.sort(function(a,b){return a.x-b.x}).map(function(i){return i.str.trim()}).join(' ').replace(/\s+/g,' ')});
  }

  /* paginas = [[{str,x,y}]] → {mes,kwh,elec,total,cargos,otros} ; lo que no aparece queda en null */
  function interpretar(paginas){
    var b={mes:null,kwh:null,elec:null,total:null,cargos:{},otros:[]},todo=paginas.map(lineas);
    var texto=plano(todo.map(function(l){return l.join('\n')}).join('\n').replace(/\n/g,' '));
    var pag=paginas.find(function(p){return p.some(function(i){return /^detalle de mi cuenta/.test(plano(i.str))})});
    if(!pag)return null;
    var ini=pag.find(function(i){return /^detalle de mi cuenta/.test(plano(i.str))});
    var der=pag.find(function(i){return /^mi consumo en el mes/.test(plano(i.str))}),tope=der&&der.x>ini.x?der.x:Infinity;
    var ls=lineas(pag.filter(function(i){return i.y<ini.y-3&&i.x<tope-2}));

    function sumar(id,n){b.cargos[id]=(b.cargos[id]||0)+n}
    var resumen=false;
    ls.some(function(l){
      var t=plano(l),s=separar(l);
      if(/^total a pagar/.test(t)){if(s)b.total=s.resta?null:s.monto;return true}
      /* Desde "Total exento" vienen subtotales que repiten lo anterior; solo el saldo anterior es un cobro aparte. */
      if(/^(total |\d+% iva|otros \$)/.test(t))resumen=true;
      if(!s)return false;
      var n=plano(s.nombre);
      if(resumen){if(/^saldo anterior/.test(n)&&s.monto)b.otros.push(s);return false}
      if(/^electricidad consumida/.test(n)&&!s.resta&&b.elec==null){
        var k=n.match(/\(([\d.,]+) ?kwh\)/);
        b.elec=s.monto;if(k)b.kwh=root.Calc.leerKwh(k[1]);
      }
      else if(!s.resta&&/^administracion del servicio/.test(n))sumar('admin',s.monto);
      else if(!s.resta&&/^transporte de (la )?electricidad/.test(n))sumar('transporte',s.monto);
      else if(!s.resta&&/^arriendo de(l)? medidor/.test(n))sumar('arriendo',s.monto);
      else if(/facilitar el pago/.test(n))sumar(s.resta?'sencilloMenos':'sencilloMas',s.monto);
      else if(!s.resta&&/^interes(es)?\b/.test(n))sumar('interes',s.monto);
      else if(s.nombre&&s.monto)b.otros.push(s);
      return false;
    });
    var m=texto.match(/consumo total del mes = ([\d.,]+) ?kwh/);
    if(b.kwh==null&&m)b.kwh=root.Calc.leerKwh(m[1]);
    m=texto.match(/periodo de lectura: ?\d\d\/\d\d\/\d{4} ?- ?\d\d\/(\d\d)\/(\d{4})/);
    if(m)b.mes=m[2]+'-'+m[1];

    /* Un cargo que no aparece vale 0 solo si con eso todo cuadra; si no, queda sin llenar para que lo revisen. */
    var suma=root.Calc.sumarDetalle(b);
    if(b.elec!=null&&b.total!=null&&b.total-b.elec===suma)
      root.Calc.CARGOS.forEach(function(c){if(b.cargos[c.id]==null)b.cargos[c.id]=0});
    return b;
  }

  function leer(archivo){
    var tarea;
    return Promise.all([import('./vendor/pdf.js'),archivo.arrayBuffer()]).then(function(r){
      r[0].GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.js',document.baseURI).href;
      tarea=r[0].getDocument({data:new Uint8Array(r[1]),isEvalSupported:false,verbosity:0});
      return tarea.promise;
    }).then(function(d){
      var n=[];for(var i=1;i<=Math.min(d.numPages,6);i++)n.push(i);
      return Promise.all(n.map(function(i){return d.getPage(i).then(function(p){return p.getTextContent()}).then(function(c){
        return c.items.map(function(t){return {str:t.str||'',x:t.transform?t.transform[4]:0,y:t.transform?t.transform[5]:0}})})}));
    }).then(function(ps){
      if(!ps.some(function(p){return p.some(function(i){return i.str.trim()})}))throw {aviso:'Este PDF es una imagen y no trae texto. Llena los datos a mano.'};
      var b=interpretar(ps);
      if(!b||(b.elec==null&&b.total==null))throw {aviso:'No reconozco esta boleta. Por ahora leo las de CGE; llena los datos a mano.'};
      return b;
    }).catch(function(e){
      if(e&&e.aviso)throw e;
      throw {aviso:e&&e.name==='PasswordException'?'El PDF tiene clave. Ábrelo sin clave o llena los datos a mano.'
        :e&&e.name==='InvalidPDFException'?'Ese archivo no es un PDF válido.':'No se pudo leer el PDF. Inténtalo de nuevo o llena los datos a mano.'};
    }).finally(function(){if(tarea)tarea.destroy()});
  }
  var api={interpretar:interpretar,leer:leer};
  if(typeof module!=='undefined'&&module.exports){root.Calc=require('./calc.js');module.exports=api}else root.Boleta=api;
})(typeof window!=='undefined'?window:globalThis);
