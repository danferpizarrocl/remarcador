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
  /* Dónde está cada texto de una línea; en una foto se descartan las marcas sueltas de los bordes. */
  function cajasDe(it,ocr){
    it=it.slice().sort(function(a,b){return a.x-b.x});
    if(ocr){
      var i=it.findIndex(function(t){return (t.str.match(/[a-záéíóúñ]/gi)||[]).length>3});
      if(i>0)it=it.slice(i);
      while(it.length>1&&(!/\d/.test(it[it.length-1].str)||(it.length>2&&/^\W*\d\W*$/.test(it[it.length-1].str)&&/\d/.test(it[it.length-2].str)))&&it.slice(1,-1).some(function(t){return /\d/.test(t.str)}))it.pop();
    }
    return it.map(function(t){return t.caja}).filter(Boolean);
  }
  /* Busca un texto que puede venir en varios trozos de la misma línea. */
  function ubicar(paginas,re,tol){
    var r=null;
    paginas.some(function(p,n){return p.some(function(a){
      if(!a.caja)return false;
      var l=p.filter(function(i){return i.str.trim()&&i.x>=a.x&&Math.abs(i.y-a.y)<=tol}).sort(function(x,y){return x.x-y.x}),t='';
      for(var k=0;k<l.length;k++){t=(t+' '+plano(l[k].str)).trim();if(re.test(t)){r={p:n,l:[l.slice(0,k+1).map(function(i){return i.caja}).filter(Boolean)]};return true}}
      return false;
    })});
    return r;
  }
  /* Medidor principal: número y lecturas de la tabla "Mi consumo en el mes actual". Con más de un medidor no se adivina. */
  function buscarMedidor(paginas,tol){
    var hay={actual:[],anterior:[]};
    function num(t){return root.Calc.leerPesos(t.replace(/[.,](?=\d{3}(\D|$))/g,''))}
    paginas.forEach(function(p,n){
      var usados=[];
      p.forEach(function(a){
        var q=plano(a.str).match(/(^|\s)(actual|anterior)\b/);
        if(!q||usados.indexOf(a)>=0)return;
        var l=p.filter(function(i){return i.str.trim()&&Math.abs(i.y-a.y)<=tol}).sort(function(x,y){return x.x-y.x}),i=l.indexOf(a),t='',k=i,m=null;
        for(;k<l.length&&!m;k++){t+=' '+plano(l[k].str);m=t.match(new RegExp(q[2]+'\\s+[-–—~]?\\s*(\\d[\\d.,]*) ?kwh'))}
        if(!m)return;
        var resto=plano(l.slice(i).map(function(x){return x.str}).join(' ')).match(new RegExp(q[2]+'\\s+[^k]*kwh\\s+(\\d{1,4})\\s+[\\d.,]+ ?kwh'));
        var id=null,j=i;
        for(;j>=0&&!id;j--)id=(j===i?plano(l[j].str).split(q[2])[0]:l[j].str).match(/(^|\s)(\d{5,12})(\s|$)/);
        var de=id&&plano(l.slice(j+1,i+1).map(function(x){return x.str}).join(' ')).match(/\b(empresa|cliente|particular)\b/);
        usados.push(a);
        hay[q[2]].push({v:num(m[1]),id:id&&id[2],de:de?de[1]:null,cte:resto?+resto[1]:1,p:n,y:a.y,l:l.slice(id?j+1:i,k).map(function(x){return x.caja}).filter(Boolean)});
      });
    });
    var c=hay.actual[0],b=hay.anterior[0];
    if(hay.actual.length!==1||hay.anterior.length!==1||c.p!==b.p||c.v==null||b.v==null)return null;
    return {m:{n:c.id||null,anterior:b.v,actual:c.v,cte:c.cte||1,de:c.de},en:{p:c.p,l:[c.l,b.l].filter(function(x){return x.length})}};
  }
  /* N° de cliente. En las de CGE la etiqueta es un dibujo: es el número suelto que se repite y que además va dentro del código de barras. Si hay dudas queda en null. */
  function buscarCliente(paginas,texto){
    var veces={},barras='',m=texto.match(/(?:n[°ºo.]* ?(?:de )?|numero (?:de )?)cliente:? ?(\d[\d.]{4,13}\d)(?![\d.]*-?\d)/);
    if(m)return m[1].replace(/\D/g,'');
    paginas.forEach(function(p){p.forEach(function(i){
      var t=i.str.trim();
      if(/^\d{20,}$/.test(t))barras+=' '+t;else if(/^\d{5,12}$/.test(t))veces[t]=(veces[t]||0)+1;
    })});
    var c=Object.keys(veces).filter(function(t){return veces[t]>1&&barras.indexOf(t)>=0});
    return c.length===1?c[0]:null;
  }
  /* A nombre de quién está la boleta y la dirección del suministro (o la de envío, si no aparece). */
  function buscarTitular(paginas){
    var r={nombre:'',direccion:'',comuna:''};
    function valor(p,re){
      var a=p.find(function(i){return re.test(plano(i.str))});if(!a)return null;
      var t=a.str.trim().replace(/^[^:)]*[:)]\s*:?\s*/,''),v=a;
      if(!t){
        v=p.filter(function(i){return i!==a&&i.str.trim()&&i.x>a.x&&Math.abs(i.y-a.y)<=2}).sort(function(x,y){return x.x-y.x})[0];
        if(!v||/:\s*$/.test(v.str))return null;
        t=v.str.trim();
      }
      return {t:t,a:a,v:v};
    }
    paginas.forEach(function(p){
      var n=!r.nombre&&valor(p,/^sr\.? ?\(a\)/);
      if(n)r.nombre=n.t.replace(/[\s.,]+$/,'').slice(0,80);
    });
    [/^direccion (de |del )?suministro ?:/,/^direccion (de )?envio ?:/].forEach(function(re){paginas.forEach(function(p){
      var d=!r.direccion&&valor(p,re);if(!d)return;
      r.direccion=d.t.replace(/[\s.,]+$/,'').slice(0,120);
      var c=p.filter(function(i){var b=d.a.y-i.y;return i.str.trim()&&b>4&&b<16&&(Math.abs(i.x-d.a.x)<=3||Math.abs(i.x-d.v.x)<=3)}).sort(function(x,y){return y.y-x.y})[0];
      if(c&&c.str.indexOf(':')<0)r.comuna=c.str.trim().replace(/[\s.,]+$/,'').slice(0,60);
    })});
    return r.nombre||r.direccion?r:null;
  }
  /* Une en líneas los textos que están a la misma altura, de arriba hacia abajo. */
  function lineas(items,tol,ocr){
    var ls=[];
    items.filter(function(i){return i.str.trim()}).sort(function(a,b){return b.y-a.y}).forEach(function(i){
      var u=ls[ls.length-1];
      if(u&&Math.abs(u.y-i.y)<=(tol||3))u.it.push(i);else ls.push({y:i.y,it:[i]});
    });
    var cajas=ls.map(function(l){return cajasDe(l.it,ocr)});
    ls=ls.map(function(l){
      var t=l.it.sort(function(a,b){return a.x-b.x}).map(function(i){return i.str.trim()});
      return (ocr?sinRuido(t).join(' $ '):t.join(' ')).replace(/\s+/g,' ');
    });
    ls.cajas=cajas;return ls;
  }

  /* En una foto: "- 5,204" o "5. 204" → "- 5.204"; quita marcas sueltas alrededor del número. */
  function limpiarMonto(s){
    var m=s.replace(/[|_\]\[]/g,'').trim().match(/^([$S]?\s*)([-–—~]?)\s*(\d[\d., ]*)$/);
    if(!m)return s;
    var d=m[3].replace(/[., ]+$/,'').replace(/[., ]+(?=\d{3}(\D|$))/g,'.');
    return (m[1]?'$ ':'')+(m[2]?'- ':'')+d;
  }

  /* paginas = [[{str,x,y,caja}]] → {mes,periodo,medidor,kwh,elec,total,cargos,otros,donde} ; donde[dato] = {p:página, l:[cajas de cada línea]} ; lo que no aparece queda en null */
  function interpretar(paginas,op){
    var ocr=op&&op.ocr,tol=ocr?op.tol:3,norm=ocr?function(s){return corregir(plano(s))}:plano;
    var b={mes:null,periodo:null,cliente:null,medidor:null,donde:{},kwh:null,elec:null,total:null,cargos:{},otros:[]},todo=paginas.map(function(p){return lineas(p,tol)});
    var texto=plano(todo.map(function(l){return l.join('\n')}).join('\n').replace(/\n/g,' '));
    var pag=paginas.find(function(p){return p.some(function(i){return /^detalle de mi cuenta/.test(norm(i.str))})})||(ocr?paginas[0]:null);
    if(!pag)return null;
    var ini=pag.find(function(i){return /^detalle de mi cuenta/.test(norm(i.str))})||{x:0,y:Infinity};
    var der=pag.find(function(i){return /^mi consumo en el mes/.test(norm(i.str))}),tope=der&&der.x>ini.x?der.x:Infinity;
    var ls=lineas(pag.filter(function(i){return i.y<ini.y-tol&&i.x<tope-2}),tol,ocr),np=paginas.indexOf(pag);

    function marca(k,i){if(ls.cajas[i].length){b.donde[k]=b.donde[k]||{p:np,l:[]};b.donde[k].l.push(ls.cajas[i])}}
    function otro(s,i){b.otros.push(s);marca('otro'+(b.otros.length-1),i)}
    function sumar(id,n,i){b.cargos[id]=(b.cargos[id]||0)+n;marca(id,i)}
    var resumen=false;
    ls.some(function(l,i){
      var t=norm(l),s=separar(l);
      if(/^total a pagar/.test(t)){if(s&&!s.resta){b.total=s.monto;marca('total',i)}return true}
      /* Desde "Total exento" vienen subtotales que repiten lo anterior; solo el saldo anterior es un cobro aparte. */
      if(/^(total |\d+% iva|otros \$)/.test(t))resumen=true;
      if(!s)return false;
      if(ocr)s.nombre=s.nombre.replace(/(\s+\S{1,2})+$/,'').replace(/n[*"'º](?=\d)/,'n°');
      var n=norm(s.nombre);
      if(/^(subsidio|descuento|abono|rebaja)/.test(n))s.resta=true;
      if(resumen){if(/^saldo anterior/.test(n)&&s.monto)otro(s,i);return false}
      if(/^electricidad consumida/.test(n)&&!s.resta&&b.elec==null){
        var k=n.match(/\(([\d.,]+) ?kwh\)/);
        b.elec=s.monto;marca('elec',i);if(k){b.kwh=root.Calc.leerKwh(k[1]);marca('kwh',i)}
      }
      else if(!s.resta&&/^administracion del servicio/.test(n))sumar('admin',s.monto,i);
      else if(!s.resta&&/^transporte de (la )?electricidad/.test(n))sumar('transporte',s.monto,i);
      else if(!s.resta&&/^arriendo de(l)? medidor/.test(n))sumar('arriendo',s.monto,i);
      else if(/facilitar el pago/.test(n))sumar(s.resta?'sencilloMenos':'sencilloMas',s.monto,i);
      else if(!s.resta&&/^interes(es)?\b/.test(n))sumar('interes',s.monto,i);
      else if(s.nombre&&s.monto)otro(s,i);
      return false;
    });
    var m=texto.match(/consumo total del mes = ([\d.,]+) ?kwh/);
    if(b.kwh==null&&m){b.kwh=root.Calc.leerKwh(m[1]);m=ubicar(paginas,/^consumo total del mes = [\d.,]+ ?kwh/,tol);if(m)b.donde.kwh=m}
    m=texto.match(/periodo de lectura: ?(\d\d)\/(\d\d)\/(\d{4}) ?- ?(\d\d)\/(\d\d)\/(\d{4})/);
    if(m){
      b.mes=m[6]+'-'+m[5];
      var de=m[3]+'-'+m[2]+'-'+m[1],a=b.mes+'-'+m[4];
      if(de<a&&!isNaN(Date.parse(de))&&!isNaN(Date.parse(a)))b.periodo={desde:de,hasta:a};
      m=ubicar(paginas,/^periodo de lectura: ?[\d/]{10} ?- ?[\d/]{10}/,tol);if(m)b.donde.mes=m;
    }

    b.cliente=buscarCliente(paginas,texto);
    if(!ocr)b.titular=buscarTitular(paginas);
    if(b.cliente){
      var ci=null,pd=Object.keys(b.donde).map(function(k){return b.donde[k].p});
      paginas.forEach(function(p,n){p.forEach(function(i){
        if(i.caja&&i.str.replace(/\D/g,'')===b.cliente&&(!ci||pd.indexOf(ci.p)<0&&pd.indexOf(n)>=0))ci={p:n,l:[[i.caja]]};
      })});
      if(ci)b.donde.cliente=ci;
    }
    m=buscarMedidor(paginas,tol);
    if(m){b.medidor=m.m;if(m.en.l.length)b.donde.medidor=m.en}

    /* Un cargo que no aparece vale 0 solo si con eso todo cuadra; si no, queda sin llenar para que lo revisen. */
    var suma=root.Calc.sumarDetalle(b);
    if(b.elec!=null&&b.total!=null&&b.total-b.elec===suma)
      root.Calc.CARGOS.forEach(function(c){if(b.cargos[c.id]==null)b.cargos[c.id]=0});
    return b;
  }

  /* Dibuja las páginas donde están los datos, para compararlos. Si no se puede, la revisión sigue sin imagen. */
  function pintar(b,hojas){
    var usa=[];Object.keys(b.donde).forEach(function(k){if(usa.indexOf(b.donde[k].p)<0)usa.push(b.donde[k].p)});
    return Promise.all(usa.map(function(n){
      var h=hojas.find(function(x){return x.n===n}),c=document.createElement('canvas');
      c.width=Math.round(h.v.width);c.height=Math.round(h.v.height);
      return h.p.render({canvasContext:c.getContext('2d'),viewport:h.v}).promise.then(function(){return c});
    })).then(function(cs){
      b.vistas=cs;Object.keys(b.donde).forEach(function(k){b.donde[k].p=usa.indexOf(b.donde[k].p)});return b;
    },function(){b.vistas=[];b.donde={};return b});
  }

  function leer(archivo){
    var tarea,hojas=[];
    return Promise.all([import('./vendor/pdf.js'),archivo.arrayBuffer()]).then(function(r){
      r[0].GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.js',document.baseURI).href;
      tarea=r[0].getDocument({data:new Uint8Array(r[1]),isEvalSupported:false,verbosity:0});
      return tarea.promise;
    }).then(function(d){
      var n=[];for(var i=1;i<=Math.min(d.numPages,6);i++)n.push(i);
      return Promise.all(n.map(function(i){return d.getPage(i).then(function(p){return p.getTextContent().then(function(c){
        var v=p.getViewport({scale:1});v=p.getViewport({scale:2400/Math.max(v.width,v.height)});hojas.push({n:i-1,p:p,v:v});
        return c.items.map(function(t){
          var m=t.transform||[0,0,0,0,0,0],h=t.height||Math.abs(m[3])||8,r=v.convertToViewportRectangle([m[4],m[5]-h*.22,m[4]+(t.width||0),m[5]+h*.8]);
          return {str:t.str||'',x:m[4],y:m[5],caja:{x0:Math.min(r[0],r[2]),y0:Math.min(r[1],r[3]),x1:Math.max(r[0],r[2]),y1:Math.max(r[1],r[3])}};
        })})})}));
    }).then(function(ps){
      if(!ps.some(function(p){return p.some(function(i){return i.str.trim()})}))throw {aviso:'Este PDF es una imagen y no trae texto. Llena los datos a mano.'};
      var b=interpretar(ps);
      if(!b||(b.elec==null&&b.total==null))throw {aviso:'No reconozco esta boleta. Por ahora leo las de CGE; llena los datos a mano.'};
      return pintar(b,hojas);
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
