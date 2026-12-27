/* Entiende la boleta de luz (formato CGE) y la lee desde un PDF; las fotos llegan por foto.js. Todo ocurre en el celular: el archivo no se envía ni se guarda. */
(function(root){
  function plano(s){return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
  /* Monto al final de la línea: "$ 1.077", "$ - 5.204", "$ -5.133" */
  function separar(l){
    var m=l.match(/^(.*?)\s*\$?\s*(-?)\s*\$?\s*(\d{1,3}(?:\.\d{3})+|\d+)$/);
    if(!m||l.indexOf('$')<0)return null;
    return {nombre:m[1].replace(/\$/g,'').trim(),monto:Number(m[3].replace(/\./g,'')),resta:m[2]==='-'};
  }
  /* Nombres conocidos: en una foto pueden venir con letras cambiadas ("Administracién"). */
  var NOMBRES=['administracion del servicio','transporte de electricidad','electricidad consumida','arriendo de medidor',
    'ajuste para facilitar el pago en efectivo, mes anterior','ajuste para facilitar el pago en efectivo, mes actual','subsidio electrico',
    'total exento','total neto','19% iva','total boleta','saldo anterior','total a pagar','detalle de mi cuenta','mi consumo en el mes actual'];
  /* Letras distintas entre el nombre n y el comienzo de t; largo = cuánto de t ocupa. */
  function comienzo(n,t){
    var p=[],i,j;t=t.slice(0,n.length+3);
    for(j=0;j<=t.length;j++)p[j]=j;
    for(i=1;i<=n.length;i++){var d=p[0];p[0]=i;for(j=1;j<=t.length;j++){var x=p[j];p[j]=Math.min(p[j]+1,p[j-1]+1,d+(n[i-1]===t[j-1]?0:1));d=x}}
    for(i=0,j=1;j<=t.length;j++)if(p[j]<p[i])i=j;
    return {d:p[i]/n.length,largo:i};
  }
  function corregir(t){
    var mejor=null,dm=.26,l=0;
    NOMBRES.forEach(function(n){var c=comienzo(n,t);if(c.d<dm){dm=c.d;mejor=n;l=c.largo}});
    return mejor?mejor+t.slice(l):t;
  }
  /* En una foto, los bordes de la hoja se leen como marcas sueltas a los lados: "1  Electricidad…  $  46.346  l" */
  function sinRuido(t){
    t=t.map(limpiarMonto);
    var n=function(s){return /^(\$ )?(- )?\d[\d.]*$/.test(s)},i=t.findIndex(function(s){return (s.match(/[a-záéíóúñ]/gi)||[]).length>3});
    if(i>0)t=t.slice(i);
    t=t.filter(function(s,j){return j===0||n(s)||/^[-–—~]$/.test(s)||s.replace(/[^\wáéíóúñ]/gi,'').length>1});
    while(t.length>1&&!n(t[t.length-1])&&t.slice(1,-1).some(n))t.pop();
    while(t.length>2&&/^\d$/.test(t[t.length-1])&&n(t[t.length-2]))t.pop();
    return t;
  }
  /* Une en líneas los textos que están a la misma altura, de arriba hacia abajo. */
  function lineas(items,tol,ocr){
    var ls=[];
    items.filter(function(i){return i.str.trim()}).sort(function(a,b){return b.y-a.y}).forEach(function(i){
      var u=ls[ls.length-1];
      if(u&&Math.abs(u.y-i.y)<=(tol||3))u.it.push(i);else ls.push({y:i.y,it:[i]});
    });
    return ls.map(function(l){
      var t=l.it.sort(function(a,b){return a.x-b.x}).map(function(i){return i.str.trim()});
      return (ocr?sinRuido(t).join(' $ '):t.join(' ')).replace(/\s+/g,' ');
    });
  }

  /* En una foto: "- 5,204" o "5. 204" → "- 5.204"; quita marcas sueltas alrededor del número. */
  function limpiarMonto(s){
    var m=s.replace(/[|_\]\[]/g,'').trim().match(/^([$S]?\s*)([-–—~]?)\s*(\d[\d., ]*)$/);
    if(!m)return s;
    var d=m[3].replace(/[., ]+$/,'').replace(/[., ]+(?=\d{3}(\D|$))/g,'.');
    return (m[1]?'$ ':'')+(m[2]?'- ':'')+d;
  }

  /* paginas = [[{str,x,y}]] → {mes,kwh,elec,total,cargos,otros} ; lo que no aparece queda en null */
  function interpretar(paginas,op){
    var ocr=op&&op.ocr,tol=ocr?op.tol:3,norm=ocr?function(s){return corregir(plano(s))}:plano;
    var b={mes:null,kwh:null,elec:null,total:null,cargos:{},otros:[]},todo=paginas.map(function(p){return lineas(p,tol)});
    var texto=plano(todo.map(function(l){return l.join('\n')}).join('\n').replace(/\n/g,' '));
    var pag=paginas.find(function(p){return p.some(function(i){return /^detalle de mi cuenta/.test(norm(i.str))})})||(ocr?paginas[0]:null);
    if(!pag)return null;
    var ini=pag.find(function(i){return /^detalle de mi cuenta/.test(norm(i.str))})||{x:0,y:Infinity};
    var der=pag.find(function(i){return /^mi consumo en el mes/.test(norm(i.str))}),tope=der&&der.x>ini.x?der.x:Infinity;
    var ls=lineas(pag.filter(function(i){return i.y<ini.y-tol&&i.x<tope-2}),tol,ocr);

    function sumar(id,n){b.cargos[id]=(b.cargos[id]||0)+n}
    var resumen=false;
    ls.some(function(l){
      var t=norm(l),s=separar(l);
      if(/^total a pagar/.test(t)){if(s)b.total=s.resta?null:s.monto;return true}
      /* Desde "Total exento" vienen subtotales que repiten lo anterior; solo el saldo anterior es un cobro aparte. */
      if(/^(total |\d+% iva|otros \$)/.test(t))resumen=true;
      if(!s)return false;
      if(ocr)s.nombre=s.nombre.replace(/(\s+\S{1,2})+$/,'').replace(/n[*"'º](?=\d)/,'n°');
      var n=norm(s.nombre);
      if(/^(subsidio|descuento|abono|rebaja)/.test(n))s.resta=true;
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
  /* Dónde está el detalle dentro de una foto, para acercarse y leerlo de nuevo. */
  function zona(items,alto,ancho,altoFoto){
    var busca=function(r){return items.find(function(i){return r.test(corregir(plano(i.str)))})};
    var a=busca(/^detalle de mi cuenta/),d=busca(/^mi consumo en el mes/),f=busca(/^total a pagar/);
    var izq=items.filter(function(i){return /^(administracion del|transporte de elec|electricidad cons|arriendo de|ajuste para|total (exento|neto|boleta))/.test(corregir(plano(i.str)))});
    if(!izq.length)return null;
    var x=Math.max(0,Math.min.apply(null,izq.map(function(i){return i.x}))-alto*2);
    var y=a?Math.max(0,-a.y-alto*2):0,hasta=f&&-f.y>y?-f.y+alto*3:altoFoto;
    return {x:x,y:y,w:(d&&d.x>x?d.x-alto:ancho)-x,h:hasta-y};
  }
  var api={interpretar:interpretar,zona:zona,leer:leer};
  if(typeof module!=='undefined'&&module.exports){root.Calc=require('./calc.js');module.exports=api}else root.Boleta=api;
})(typeof window!=='undefined'?window:globalThis);
