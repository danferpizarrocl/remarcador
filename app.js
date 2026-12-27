var APP_NAME=document.title,APP_VERSION='0.6';
(function(){
  'use strict';
  var CLAVE='remarcador.hogares',CLAVE_VIEJA='remarcador.datos',MAX=30,$=function(id){return document.getElementById(id)};
  var P=Calc.pesos,K=Calc.kwh,abierto=null,archivo=null;

  /* ---------- Datos ---------- */
  function nuevoId(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
  function medidor(n){return {id:nuevoId(),nombre:'Remarcador '+n,anterior:null,actual:null}}
  function mesHoy(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)}
  function mesSiguiente(m){var p=m.split('-').map(Number);return p[1]===12?(p[0]+1)+'-01':p[0]+'-'+('0'+(p[1]+1)).slice(-2)}
  function mesTexto(m){
    var p=m.split('-'),n=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    return n[p[1]-1]+' '+p[0];
  }
  function hogar(nombre,n){
    var m=[];for(var i=1;i<=n;i++)m.push(medidor(i));
    return {id:nuevoId(),nombre:nombre,actual:{mes:mesHoy(),kwh:null,elec:null,total:null,cargos:{},otros:[],medidores:m},historial:[]};
  }
  /* todo = {activo, hogares:[{id,nombre,actual,historial}]} ; datos = el hogar que se está viendo */
  function cargar(){
    var d;
    try{d=JSON.parse(localStorage.getItem(CLAVE));if(d&&d.hogares&&d.hogares.length)return d}catch(e){}
    /* Hasta la 0.4 había un solo hogar. Se copia y el original queda intacto en su clave. */
    try{d=JSON.parse(localStorage.getItem(CLAVE_VIEJA));if(d&&d.actual&&d.historial){
      d.actual.otros=d.actual.otros||[];
      var h={id:nuevoId(),nombre:'Mi hogar',actual:d.actual,historial:d.historial};
      return {activo:h.id,hogares:[h]};
    }}catch(e){}
    return null;
  }
  var todo=cargar(),primera=!todo,datos;
  if(primera){datos=hogar('Mi hogar',2);todo={activo:datos.id,hogares:[datos]}}
  else datos=todo.hogares.find(function(h){return h.id===todo.activo})||todo.hogares[0];
  var simulando=false;
  function guardar(){
    if(simulando)return true;
    try{localStorage.setItem(CLAVE,JSON.stringify(todo));return true}
    catch(e){avisar('No se pudo guardar en este celular');return false}
  }

  /* ---------- Utilidades ---------- */
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
  function ic(n){return '<svg class="ic" aria-hidden="true"><use href="#i-'+n+'"/></svg>'}
  function dl(filas){return '<dl class="datos">'+filasHtml(filas)+'</dl>'}
  function filasHtml(f){return f.map(function(x){return '<div'+(x[2]?' class="suma"':'')+'><dt>'+esc(x[0])+'</dt><dd>'+esc(x[1])+'</dd></div>'}).join('')}
  var tAviso;
  function avisar(t){var a=$('aviso');a.textContent=t;a.classList.add('ver');clearTimeout(tAviso);tAviso=setTimeout(function(){a.classList.remove('ver')},3200)}
  function confirmar(texto,si,fn){
    $('confTexto').textContent=texto;$('confSi').textContent=si;
    $('confSi').onclick=function(){$('dlgConfirma').close();fn()};
    $('dlgConfirma').showModal();
  }
  $('confNo').onclick=function(){$('dlgConfirma').close()};

  /* Campo numérico: guarda mientras se escribe y ordena el formato al salir. */
  function conectar(inp,obj,prop,tipo,alCambiar){
    var leer=tipo==='pesos'?Calc.leerPesos:Calc.leerKwh,fmt=tipo==='pesos'?P:K;
    var poner=function(){inp.value=obj[prop]==null?'':fmt(obj[prop])};
    poner();
    inp.oninput=function(){obj[prop]=leer(inp.value);if(alCambiar)alCambiar();else{guardar();resumenMes()}};
    inp.onblur=poner;
    inp.onfocus=function(){inp.select()};
  }

  /* ---------- Mes ---------- */
  var ICONO={admin:'admin',transporte:'transporte',arriendo:'medidor',sencilloMas:'mas',sencilloMenos:'menos',interes:'interes'};
  function pintarMes(){
    var a=datos.actual;
    $('mes').value=a.mes;$('mes').disabled=!!datos.pausa;
    $('mes').onchange=function(){if(/^\d{4}-\d{2}$/.test(this.value)){a.mes=this.value;guardar()}else this.value=a.mes};
    conectar($('kwh'),a,'kwh','kwh');conectar($('elec'),a,'elec','pesos');conectar($('total'),a,'total','pesos');
    $('cargos').innerHTML=Calc.CARGOS.map(function(c){
      return '<label class="campo"><span>'+ic(ICONO[c.id])+c.label+' ($)</span>'+(c.ayuda?'<small>'+c.ayuda+'</small>':'')+
        '<input data-c="'+c.id+'" inputmode="numeric" autocomplete="off" placeholder="0 si no viene"></label>'}).join('');
    $('cargos').querySelectorAll('input').forEach(function(i){conectar(i,a.cargos,i.dataset.c,'pesos')});
    pintarOtros();pintarMedidores();
  }
  function pintarOtros(){
    var a=datos.actual,caja=$('otros');
    caja.innerHTML=a.otros.map(function(o,i){
      return '<div class="otro" data-i="'+i+'"><b>'+ic('otros')+'Otros</b><label class="campo"><span>¿Qué es?</span><input class="que" maxlength="60" autocomplete="off" placeholder="Ej.: Subsidio eléctrico"></label>'+
        '<label class="campo"><span>Monto ($)</span><input class="monto" inputmode="numeric" autocomplete="off" placeholder="$0"></label>'+
        '<div class="seg"><button type="button" data-r="">Suma</button><button type="button" data-r="1">Descuenta</button></div><button class="quitar">'+ic('quitar')+'Quitar</button></div>'}).join('');
    caja.querySelectorAll('.otro').forEach(function(t){
      var o=a.otros[+t.dataset.i],q=t.querySelector('.que'),bs=t.querySelectorAll('.seg button');
      q.value=o.nombre;q.oninput=function(){o.nombre=q.value.trim();guardar();resumenMes()};
      conectar(t.querySelector('.monto'),o,'monto','pesos');
      function marcar(){bs.forEach(function(b){b.setAttribute('aria-pressed',!!b.dataset.r===o.resta)})}
      bs.forEach(function(b){b.onclick=function(){o.resta=!!b.dataset.r;marcar();guardar();resumenMes()}});marcar();
      t.querySelector('.quitar').onclick=function(){a.otros.splice(a.otros.indexOf(o),1);guardar();pintarOtros();resumenMes()};
    });
  }
  /* Mes guardado del que viene la lectura anterior, si es la misma y no se pidió corregirla. */
  function vieneDe(m){
    if(m.libre||m.anterior==null)return null;
    var h=datos.historial.find(function(x){return x.mes<datos.actual.mes}),o=h&&h.medidores.find(function(x){return x.id===m.id});
    return o&&o.actual===m.anterior?h.mes:null;
  }
  function pintarMedidores(){
    var a=datos.actual,caja=$('medidores');
    caja.innerHTML=a.medidores.map(function(m,i){
      return '<div class="tarjeta" data-i="'+i+'"><h3>'+ic('medidor')+esc(m.nombre)+'</h3><div class="par">'+
        '<label class="campo"><span>Lectura anterior</span><input class="ant" inputmode="decimal" autocomplete="off" placeholder="0"></label>'+
        '<label class="campo"><span>Lectura actual</span><input class="act" inputmode="decimal" autocomplete="off" placeholder="0"></label></div>'+
        (vieneDe(m)?'<p class="viene"><span>'+ic('candado')+'La anterior viene de '+mesTexto(vieneDe(m)).toLowerCase()+'</span><button type="button">Corregir</button></p>':'')+
        '<p class="estado" role="status"></p></div>'}).join('');
    caja.querySelectorAll('.tarjeta').forEach(function(t){
      var m=a.medidores[+t.dataset.i],c=t.querySelector('.viene button');
      if(c)c.onclick=function(){
        confirmar('La lectura anterior de '+m.nombre+' es la que guardaste en '+mesTexto(vieneDe(m)).toLowerCase()+'. Si la cambias aquí, el mes guardado no cambia.','Corregir igual',function(){
          m.libre=true;guardar();pintarMedidores();
          var n=caja.querySelector('[data-i="'+a.medidores.indexOf(m)+'"] .ant');if(!n.disabled)n.focus();
        });
      };
      conectar(t.querySelector('.ant'),m,'anterior','kwh');conectar(t.querySelector('.act'),m,'actual','kwh');
    });
    resumenMes();
  }
  function resumenMes(){
    var a=datos.actual,r=Calc.calcular(a),f=[];
    if(r.costoKwh!=null)f.push(['Costo por kWh',P(r.costoKwh,2)]);
    if(r.comunes!=null){f.push(['Servicios comunes',P(r.comunes)]);f.push(['Cada uno (entre '+r.partes+')',P(r.comunesCadaUno)])}
    $('resBoleta').innerHTML=filasHtml(f);
    var e=$('resDetalle');
    var nF=r.cargosFaltan.length;
    if(r.comunes==null||nF===Calc.CARGOS.length){e.textContent='';e.className='estado'}
    else if(nF){e.className='estado';e.textContent='Detalle: '+(nF===1?'falta 1 cargo':'faltan '+nF+' cargos')+' por llenar.'}
    else if(r.otrosFaltan){e.className='estado';e.textContent='En Otros falta el nombre o el monto.'}
    else{
      var ok=r.detalleDif===0;e.className='estado '+(ok?'ok':'mal');
      e.textContent=ok?'El detalle suma '+P(r.detalle)+' y cuadra con los servicios comunes: OK 👍'
        :'El detalle suma '+P(r.detalle)+' y los servicios comunes son '+P(r.comunes)+': hay '+P(Math.abs(r.detalleDif))+' de diferencia. Deben cuadrar.';
    }
    /* Se abren por pasos: primero la boleta y luego cada remarcador, cuando el anterior está completo. */
    var espera=r.boletaLista?null:'Se desbloquea cuando la boleta esté completa y cuadre.';
    document.querySelectorAll('#medidores .tarjeta').forEach(function(t,i){
      var o=r.medidores[i],s=t.querySelector('.estado'),cerrado=!!espera;
      t.classList.toggle('bloqueado',cerrado);
      t.querySelector('.act').disabled=cerrado;t.querySelector('.ant').disabled=cerrado||!!t.querySelector('.viene');
      s.className='estado'+(o.menor&&!cerrado?' mal':'');
      if(cerrado)s.innerHTML=ic('candado')+esc(espera);
      else s.textContent=o.consumo==null?'':o.menor?'La lectura actual es menor que la anterior. Revísala.':'Consumo: '+K(o.consumo)+' kWh';
      if(!espera&&(o.consumo==null||o.menor))espera='Se desbloquea al completar '+o.nombre+'.';
    });
  }
  $('agregarOtro').onclick=function(){
    datos.actual.otros.push({nombre:'',monto:null,resta:true});guardar();pintarOtros();resumenMes();
    $('otros').lastElementChild.querySelector('.que').focus();
  };

  /* ---------- Subir boleta ---------- */
  var leida=null;
  $('subir').onclick=function(){$('archivoPdf').click()};
  $('foto').onclick=function(){$('dlgFoto').showModal()};
  $('cancelarFoto').onclick=function(){$('dlgFoto').close()};
  $('usarCamara').onclick=function(){$('archivoCamara').click()};
  $('usarGaleria').onclick=function(){$('archivoImagen').click()};
  function leyendo(b,texto){
    var s=b.querySelector('span'),antes=s.textContent;
    $('subir').disabled=$('foto').disabled=true;s.textContent=texto;
    return {decir:function(t){s.textContent=t},listo:function(){$('subir').disabled=$('foto').disabled=false;s.textContent=antes}};
  }
  $('archivoPdf').onchange=function(){
    var f=this.files[0],l;this.value='';if(!f)return;
    l=leyendo($('subir'),'Leyendo…');
    Boleta.leer(f).then(function(b){revisar(b)},function(e){avisar(e.aviso)}).then(l.listo);
  };
  $('archivoCamara').onchange=$('archivoImagen').onchange=function(){
    var f=this.files[0],l;this.value='';if(!f)return;
    $('dlgFoto').close();l=leyendo($('foto'),'Preparando…');
    Foto.leer(f,function(p){l.decir(p==null?'Preparando…':'Leyendo '+p+'%')})
      .then(function(b){revisar(b,true)},function(e){avisar(e.aviso)}).then(l.listo);
  };
  function revisar(b,foto){
    leida=b;
    $('revNota').textContent=foto?'Esto leí en la foto. Compara cada monto con tu boleta y toca el que quieras corregir.':'Esto encontré en el PDF. Toca un valor para corregirlo.';
    var a=datos.actual,filas=[['Mes',b,'mes','mes'],['kWh consumidos',b,'kwh','kwh'],['Electricidad consumida',b,'elec','pesos'],['Total a pagar',b,'total','pesos']]
      .concat(Calc.CARGOS.map(function(c){return [c.label+(c.resta?' (descuenta)':''),b.cargos,c.id,'pesos']}),
        b.otros.map(function(o){return ['Otros: '+o.nombre+(o.resta?' (descuenta)':' (suma)'),o,'monto','pesos']}));
    $('revision').innerHTML=filas.map(function(f){
      return '<label class="rev"><span>'+esc(f[0])+(f[1][f[2]]==null?'<em>No lo encontré</em>':'')+'</span><input '+
        (f[3]==='mes'?'type="month"':'inputmode="'+(f[3]==='kwh'?'decimal':'numeric')+'" autocomplete="off"')+'></label>'}).join('');
    $('revision').querySelectorAll('input').forEach(function(i,n){
      var f=filas[n];
      if(f[3]==='mes'){i.value=b.mes||'';i.onchange=function(){b.mes=i.value||null}}
      else conectar(i,f[1],f[2],f[3],estadoRevision);
    });
    $('revReemplaza').hidden=a.kwh==null&&a.elec==null&&a.total==null&&!a.otros.length&&!Object.keys(a.cargos).some(function(k){return a.cargos[k]!=null});
    estadoRevision();$('dlgBoleta').showModal();$('dlgBoleta').scrollTop=0;
  }
  function estadoRevision(){
    var r=Calc.calcular({kwh:leida.kwh,elec:leida.elec,total:leida.total,cargos:leida.cargos,otros:leida.otros,medidores:[]}),e=$('revEstado');
    var ok=!r.falta.length&&r.detalleDif===0;
    e.className='estado '+(ok?'ok':'mal');
    e.textContent=ok?'El detalle suma '+P(r.detalle)+' y cuadra con la boleta: OK 👍':r.falta.length?'Faltan datos: complétalos aquí o después en Mes.'
      :'No cuadra: hay '+P(Math.abs(r.detalleDif))+' de diferencia. Compara los montos con tu boleta.';
  }
  $('cancelarBoleta').onclick=function(){$('dlgBoleta').close()};
  $('usarBoleta').onclick=function(){
    var a=datos.actual;
    if(leida.mes&&!datos.pausa)a.mes=leida.mes;
    ['kwh','elec','total','cargos','otros'].forEach(function(k){a[k]=leida[k]});
    guardar();pintarMes();$('dlgBoleta').close();avisar('Boleta lista. Ahora ingresa las lecturas.');
  };

  $('verResultado').onclick=function(){ir('resultado')};

  /* ---------- Resultado ---------- */
  function resultadoHtml(d,r,cierre){
    var e=Imagen.estado(r);
    return '<div class="tarjeta">'+dl([['Total de la boleta',P(d.total)],['Costo por kWh',P(r.costoKwh,2)],['Servicios comunes',P(r.comunes)],
        ['Consumo de la boleta',K(d.kwh)+' kWh'],['Consumo de los remarcadores',K(r.kwhRemarcadores)+' kWh'],[d.principal?'Total repartido':'Total remarcadores',P(r.totalRemarcadores),1]])+
      '<p class="estado '+(e.ok?'ok':'mal')+'">'+esc(e.texto)+'</p>'+(r.repartido?'<p class="estado">'+esc(K(r.sinRegistrar)+' kWh repartidos '+(r.repartidoA?'a '+r.repartidoA:'en partes iguales'))+'</p>':'')+
      '<div data-reparto></div><div data-cierre></div><button class="btn'+(cierre?' sec':'')+'" data-img="todos">'+ic('compartir')+'Compartir resumen</button></div>'+
      r.medidores.map(function(o,i){
        return '<div class="tarjeta"><h3>'+ic(o.principal?'casa':'medidor')+esc(o.nombre)+'</h3>'+dl((o.principal?[]:[['Lecturas',K(o.anterior)+' → '+K(o.actual)]]).concat([[o.principal?'Consumo (resto de la boleta)':'Consumo',K(o.consumo)+' kWh']],
          o.extra?[['Parte de kWh faltantes','+'+K(o.extra)+' kWh']]:[],
          [['Pago por consumo',P(o.pagoKwh)],['Servicios comunes',P(o.comunes)],['Total del mes',P(o.total),1]]))+
          '<button class="btn sec" data-img="'+i+'">'+ic('compartir')+'Compartir '+(o.principal?'casa principal':'este remarcador')+'</button></div>'}).join('');
  }
  function conectarImagenes(caja,d,r){
    caja.querySelectorAll('[data-img]').forEach(function(b){b.onclick=function(){
      var k=b.dataset.img,mes=mesDe(d),uno=k==='todos'?null:r.medidores[+k];
      var c=uno?Imagen.individual(d,r,uno,APP_NAME,mes):Imagen.general(d,r,APP_NAME,mes);
      c.toBlob(function(blob){
        var n=(uno?uno.nombre:'resumen').normalize('NFD').replace(/[^\w]+/g,'-').toLowerCase();
        archivo=new File([blob],'luz-'+d.mes+'-'+n+'.png',{type:'image/png'});
        URL.revokeObjectURL($('vistaPrevia').src);$('vistaPrevia').src=URL.createObjectURL(archivo);
        $('dlgImagen').showModal();
      },'image/png');
    }});
  }
  $('cerrarImagen').onclick=function(){$('dlgImagen').close()};
  $('compartir').onclick=function(){
    if(navigator.canShare&&navigator.canShare({files:[archivo]})){
      navigator.share({files:[archivo]}).then(function(){$('dlgImagen').close()},function(e){if(e.name!=='AbortError')descargar()});
    }else descargar();
  };
  function descargar(){
    var l=document.createElement('a');l.href=$('vistaPrevia').src;l.download=archivo.name;l.click();
    avisar('Imagen descargada. Adjúntala en WhatsApp.');
  }
  function pintarResultado(){
    var a=datos.actual,r=Calc.calcular(a),v=$('v-resultado');
    var t='<h2>'+ic('resultado')+mesTexto(a.mes)+'</h2>';
    if(!r.completo){
      v.innerHTML=t+'<div class="tarjeta">'+(r.errores.length?'<strong class="mal">Hay que corregir</strong><ul class="falta">'+r.errores.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>':'')+
        (r.falta.length?'<strong>Falta ingresar</strong><ul class="falta">'+r.falta.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>':'')+
        '<button class="btn" id="volver">'+ic('mes')+'Completar datos</button></div>';
      $('volver').onclick=function(){ir('mes')};return;
    }
    v.innerHTML=t+resultadoHtml(a,r,!simulando);
    if(!simulando)v.querySelector('[data-cierre]').innerHTML='<button class="btn" id="nuevoMes">'+(datos.pausa?ic('listo')+'Guardar corrección':ic('nuevo')+'Guardar y empezar nuevo mes')+'</button>';
    conectarImagenes(v,a,r);botonReparto(v.querySelector('[data-reparto]'),a,r);
    if(simulando)return;
    $('nuevoMes').onclick=datos.pausa?confirmarCorreccion:function(){
      var ya=datos.historial.some(function(h){return h.mes===a.mes});
      confirmar(mesTexto(a.mes)+' quedará en el historial'+(ya?' y reemplazará al que ya estaba guardado':'')+
        '. La boleta quedará en blanco para '+mesTexto(mesSiguiente(a.mes)).toLowerCase()+'.\n\nPasan a ser lecturas anteriores:\n'+
        a.medidores.map(function(m){return '• '+m.nombre+': '+K(m.actual)}).join('\n'),'Guardar y empezar',nuevoMes);
    };
  }

  /* ---------- Corregir el último mes guardado ---------- */
  /* pausa = el mes en curso, que espera mientras se corrige. El mes guardado no cambia hasta confirmar. */
  function empezarCorreccion(h){
    datos.pausa=datos.actual;datos.actual=JSON.parse(JSON.stringify(h));
    datos.actual.otros=datos.actual.otros||[];
    guardar();abierto=null;pintarMes();ir('mes');
  }
  function cancelarCorreccion(){
    datos.actual=datos.pausa;delete datos.pausa;guardar();pintarMes();ir('mes');
  }
  /* Lecturas anteriores del mes en curso que deben seguir a la corrección */
  function arrastre(){
    var c=datos.actual,v=datos.historial.find(function(h){return h.mes===c.mes});
    return datos.pausa.medidores.map(function(m){
      var n=c.medidores.find(function(x){return x.id===m.id}),o=v&&v.medidores.find(function(x){return x.id===m.id});
      return n&&o&&m.anterior===o.actual&&n.actual!==o.actual?{m:m,de:o.actual,a:n.actual}:null;
    }).filter(Boolean);
  }
  function confirmarCorreccion(){
    var c=datos.actual,l=arrastre();
    confirmar('La corrección reemplazará '+mesTexto(c.mes).toLowerCase()+' en el historial.'+(l.length?'\n\nTambién cambia la lectura anterior de '+mesTexto(datos.pausa.mes).toLowerCase()+':\n'+
      l.map(function(x){return '• '+x.m.nombre+': '+K(x.de)+' → '+K(x.a)}).join('\n'):'\n\nLas lecturas de '+mesTexto(datos.pausa.mes).toLowerCase()+' no cambian.'),'Guardar corrección',function(){
      var copia=JSON.stringify(datos.historial),pausa=datos.pausa;
      l.forEach(function(x){x.m.anterior=x.a});
      datos.historial=datos.historial.map(function(h){return h.mes===c.mes?c:h});
      datos.actual=pausa;delete datos.pausa;
      if(!guardar()){l.forEach(function(x){x.m.anterior=x.de});datos.historial=JSON.parse(copia);datos.pausa=pausa;datos.actual=c;return}
      pintarMes();ir('mes');avisar(mesTexto(c.mes)+' quedó corregido');
    });
  }

  /* ---------- Simulación: se usa toda la app con un hogar de ejemplo que nunca se guarda ---------- */
  function simular(){
    var ms=datos.actual.medidores,n=ms.length,pr=!!datos.actual.principal,t=pr?150:200,h=hogar('Simulación',0);
    h.actual.kwh=200;h.actual.elec=40000;h.actual.total=45000;h.actual.principal=pr;
    h.actual.cargos={admin:1000,transporte:5000,arriendo:400,sencilloMas:50,sencilloMenos:50,interes:0};
    h.actual.otros=[{nombre:'Subsidio eléctrico',monto:1400,resta:true}];
    h.actual.medidores=ms.map(function(m,i){
      var c=i===n-1?t-Math.floor(t/n)*(n-1):Math.floor(t/n);return {id:nuevoId(),nombre:m.nombre,anterior:1000*(i+1),actual:1000*(i+1)+c}});
    simulando=true;datos=h;abierto=null;pintarHogarActual();pintarMes();ir('mes');
  }
  function salirSimulacion(){
    simulando=false;datos=todo.hogares.find(function(h){return h.id===todo.activo})||todo.hogares[0];
    abierto=null;pintarHogarActual();pintarMes();ir('ajustes');
  }
  function pintarBanda(){
    var b=$('banda'),x=b.querySelector('button');
    b.hidden=!simulando&&!datos.pausa;
    b.querySelector('p').textContent=simulando?'Simulación: nada de esto se guarda':datos.pausa?'Corrigiendo '+mesTexto(datos.actual.mes).toLowerCase():'';
    x.textContent=simulando?'Salir':'Cancelar';
    x.onclick=simulando?salirSimulacion:function(){confirmar('¿Descartar la corrección? '+mesTexto(datos.actual.mes)+' queda como estaba.','Descartar',cancelarCorreccion)};
  }

  function botonReparto(caja,a,r){
    if(r.sinRegistrar<=0)return;
    var b=document.createElement('button');b.className='btn sec';b.id='btnReparto';
    b.innerHTML=r.repartido?ic('deshacer')+'Deshacer reparto':ic('repartir')+'Repartir kWh faltantes';caja.appendChild(b);
    b.onclick=function(){
      if(r.repartido){delete a.reparto;guardar();pintarResultado();return}
      var kwh=K(r.sinRegistrar);
      $('repTitulo').textContent='Repartir '+kwh+' kWh';
      $('opcionesReparto').innerHTML='<label class="op"><input type="radio" name="rep" value="todos" checked><span><strong>En partes iguales</strong><small>'+
        K(r.sinRegistrar/r.medidores.length)+' kWh a cada uno</small></span></label>'+r.medidores.map(function(o){
        return '<label class="op"><input type="radio" name="rep" value="'+esc(o.id)+'"><span><strong>Todo a '+esc(o.nombre)+'</strong><small>'+kwh+' kWh, por ejemplo si se instaló a mitad de mes</small></span></label>'}).join('');
      $('repartir').onclick=function(){
        a.reparto={a:document.querySelector('[name=rep]:checked').value,kwh:r.sinRegistrar};
        guardar();$('dlgReparto').close();pintarResultado();scrollTo(0,0);
      };
      $('dlgReparto').showModal();
    };
  }
  $('cancelarReparto').onclick=function(){$('dlgReparto').close()};
  function nuevoMes(){
    var antes=datos.historial,a=datos.actual;
    datos.historial=datos.historial.filter(function(h){return h.mes!==a.mes});
    datos.historial.push(a);
    datos.historial.sort(function(x,y){return x.mes<y.mes?1:-1});
    datos.actual={mes:mesSiguiente(a.mes),kwh:null,elec:null,total:null,cargos:{},otros:[],principal:!!a.principal,
      medidores:a.medidores.map(function(m){return {id:m.id,nombre:m.nombre,anterior:m.actual,actual:null}})};
    if(!guardar()){datos.historial=antes;datos.actual=a;ir('resultado');return}
    pintarMes();ir('mes');avisar(mesTexto(a.mes)+' guardado en el historial');
  }

  /* ---------- Historial ---------- */
  function pintarHistorial(){
    var v=$('v-historial'),h=datos.historial.find(function(x){return x.mes===abierto});
    if(h){
      var r=Calc.calcular(h,true);
      v.innerHTML='<h2>'+ic('historial')+mesTexto(h.mes)+'</h2>'+resultadoHtml(h,r)+'<button class="btn sec" id="atras">Volver al historial</button>'+(datos.pausa?'':
        (h===datos.historial[0]?'<button class="btn sec" id="corregir">'+ic('corregir')+'Corregir este mes</button>':'')+
        '<button class="btn borrar" id="borrar">'+ic('basura')+'Borrar este mes</button>');
      if($('corregir'))$('corregir').onclick=function(){empezarCorreccion(h)};
      conectarImagenes(v,h,r);
      $('atras').onclick=function(){abierto=null;ir('historial')};
      if($('borrar'))$('borrar').onclick=function(){confirmar('¿Borrar '+mesTexto(h.mes)+' del historial? No se puede recuperar.','Borrar',function(){
        datos.historial.splice(datos.historial.indexOf(h),1);guardar();abierto=null;ir('historial')})};
      return;
    }
    v.innerHTML='<h2>'+ic('historial')+'Historial</h2>'+(datos.historial.length?datos.historial.map(function(x){
      return '<button class="tarjeta fila" data-mes="'+x.mes+'"><span>'+mesTexto(x.mes)+'</span><b>'+P(x.total)+'</b></button>'}).join('')
      :'<p class="nota">Aquí aparecerán los meses que guardes desde Resultado.</p>');
    v.querySelectorAll('[data-mes]').forEach(function(b){b.onclick=function(){abierto=b.dataset.mes;ir('historial')}});
  }

  /* ---------- Hogares y ajustes ---------- */
  function mesDe(d){return mesTexto(d.mes)+(simulando?' · Simulación':todo.hogares.length>1?' · '+datos.nombre:'')}
  function pintarHogarActual(){var e=$('hogarActual');e.hidden=todo.hogares.length<2;e.textContent=datos.nombre}
  function usarHogar(h){
    datos=h;todo.activo=h.id;abierto=null;guardar();pintarHogarActual();pintarMes();
  }
  var cantidad=2;
  function marcarCantidad(n){
    cantidad=n;
    document.querySelectorAll('.cuatro button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.n===String(n))});
    $('campoMas').hidden=n!=='mas';$('hogarError').textContent='';
  }
  document.querySelectorAll('.cuatro button').forEach(function(b){b.onclick=function(){
    marcarCantidad(b.dataset.n);if(b.dataset.n==='mas')$('hogarMas').focus()}});
  function pedirHogar(){
    $('hogarTitulo').textContent=primera?'Te damos la bienvenida a '+APP_NAME:'Agregar hogar';
    $('hogarNota').textContent=primera?'Cuéntame de tu casa para dejar todo listo. Te lo pregunto una sola vez.':'Tendrá su propia boleta, lecturas e historial.';
    $('hogarNombre').value=primera?'Mi hogar':'';$('hogarNombre').placeholder='Ej.: Casa de la playa';$('hogarMas').value='';
    $('crearHogar').textContent=primera?'Empezar':'Agregar hogar';$('cancelarHogar').hidden=primera;
    marcarCantidad(2);$('dlgHogar').showModal();
  }
  $('dlgHogar').addEventListener('cancel',function(e){if(primera)e.preventDefault()});
  $('dlgHogar').addEventListener('close',function(){if(primera)pedirHogar()});
  $('cancelarHogar').onclick=function(){$('dlgHogar').close()};
  $('crearHogar').onclick=function(){
    var n=cantidad==='mas'?Calc.leerPesos($('hogarMas').value):+cantidad;
    if(!n||n>MAX){$('hogarError').textContent='Escribe cuántos remarcadores son, de 1 a '+MAX+'.';$('hogarMas').focus();return}
    var h=hogar($('hogarNombre').value.trim()||(primera?'Mi hogar':'Hogar '+(todo.hogares.length+1)),n);
    if(primera)todo.hogares=[h];else todo.hogares.push(h);
    primera=false;$('dlgHogar').close();usarHogar(h);ir('mes');
  };
  function pintarAjustes(){
    var v=$('v-ajustes'),a=datos.actual;
    if(datos.pausa){
      v.innerHTML='<h2>'+ic('ajustes')+'Ajustes</h2><div class="tarjeta"><p class="nota">Estás corrigiendo '+mesTexto(a.mes).toLowerCase()+'. Termina o cancela la corrección para cambiar los ajustes.</p><button class="btn" id="volverMes">Volver a Mes</button></div>';
      $('volverMes').onclick=function(){ir('mes')};return;
    }
    v.innerHTML='<h2>'+ic('ajustes')+'Ajustes</h2><div class="tarjeta"><h3>'+ic('casa')+'Hogar actual</h3>'+
      '<label class="campo"><span>Nombre</span><input id="nomHogar" maxlength="30" autocomplete="off"></label>'+
      '<p class="pregunta">Remarcadores</p><div id="listaMed">'+a.medidores.map(function(m,i){
        return '<div class="cab">'+ic('medidor')+'<input maxlength="30" autocomplete="off" aria-label="Nombre del remarcador '+(i+1)+'">'+
          (a.medidores.length>1?'<button class="quitar">'+ic('quitar')+'Quitar</button>':'')+'</div>'}).join('')+'</div>'+
      (a.medidores.length<MAX?'<button class="btn sec" id="agregar">'+ic('mas')+'Agregar remarcador</button>':'')+
      '<label class="interruptor"><input type="checkbox" id="principal"'+(a.principal?' checked':'')+'><span><strong>Hay una casa principal sin remarcador</strong><small>Paga los kWh que no marcan los remarcadores y su parte de los servicios comunes.</small></span></label></div>'+
      (simulando?'':'<div class="tarjeta"><h3>'+ic('simular')+'Simular</h3><p class="nota">Prueba un cálculo con números de ejemplo. No se guarda ni cambia tus datos.</p><button class="btn sec" id="simular">Empezar simulación</button></div>')+
      (simulando?'':'<div class="tarjeta"><h3>'+ic('casa')+'Tus hogares</h3>'+todo.hogares.map(function(h){
        return '<button class="hogar" data-h="'+esc(h.id)+'" aria-pressed="'+(h===datos)+'"><span>'+esc(h.nombre)+'</span>'+(h===datos?ic('listo'):'')+'</button>'}).join('')+
      '<button class="btn sec" id="agregarHogar">'+ic('mas')+'Agregar hogar</button>'+
      (todo.hogares.length>1?'<button class="btn borrar" id="borrarHogar">'+ic('basura')+'Borrar '+esc(datos.nombre)+'</button>':'')+'</div>')+
      '<button class="btn" id="volverMes">Volver a Mes</button>';
    var nh=$('nomHogar');nh.value=datos.nombre;
    nh.oninput=function(){datos.nombre=nh.value.trim()||'Mi hogar';guardar();pintarHogarActual()};
    nh.onblur=function(){nh.value=datos.nombre;var s=v.querySelector('.hogar[aria-pressed=true] span');if(s)s.textContent=datos.nombre};
    v.querySelectorAll('#listaMed .cab').forEach(function(c,i){
      var m=a.medidores[i],n=c.querySelector('input'),q=c.querySelector('.quitar');
      n.value=m.nombre;
      n.oninput=function(){m.nombre=n.value.trim()||'Remarcador '+(i+1);guardar()};
      n.onblur=function(){n.value=m.nombre};
      if(q)q.onclick=function(){confirmar('¿Quitar "'+m.nombre+'" y sus lecturas? Los meses guardados no cambian.','Quitar',function(){
        a.medidores.splice(a.medidores.indexOf(m),1);guardar();pintarAjustes()})};
    });
    if($('agregar'))$('agregar').onclick=function(){
      var n=a.medidores.length+1;
      while(a.medidores.some(function(m){return m.nombre==='Remarcador '+n}))n++;
      a.medidores.push(medidor(n));guardar();pintarAjustes();
    };
    v.querySelectorAll('[data-h]').forEach(function(b){b.onclick=function(){
      var h=todo.hogares.find(function(x){return x.id===b.dataset.h});
      if(h===datos)return;
      usarHogar(h);ir('mes');avisar('Ahora ves '+h.nombre);
    }});
    $('principal').onchange=function(){a.principal=this.checked;delete a.reparto;guardar()};
    if($('simular'))$('simular').onclick=simular;
    if($('agregarHogar'))$('agregarHogar').onclick=pedirHogar;
    if($('borrarHogar'))$('borrarHogar').onclick=function(){
      var k=datos.historial.length;
      confirmar('¿Borrar "'+datos.nombre+'" con su boleta, sus lecturas y '+(k===1?'1 mes guardado':k+' meses guardados')+'? No se puede recuperar.','Borrar hogar',function(){
        todo.hogares.splice(todo.hogares.indexOf(datos),1);usarHogar(todo.hogares[0]);ir('ajustes')});
    };
    $('volverMes').onclick=function(){ir('mes')};
  }
  $('ajustes').onclick=function(){ir('ajustes')};

  /* ---------- Modo claro / oscuro ---------- */
  var raiz=document.documentElement,sis=matchMedia('(prefers-color-scheme:dark)');
  function esOscuro(){return raiz.dataset.tema?raiz.dataset.tema==='oscuro':sis.matches}
  function pintarTema(){
    var o=esOscuro(),b=$('tema');b.classList.toggle('oscuro',o);
    b.setAttribute('aria-label',o?'Cambiar a modo claro':'Cambiar a modo oscuro');b.title=b.getAttribute('aria-label');
  }
  $('tema').onclick=function(){
    raiz.dataset.tema=esOscuro()?'claro':'oscuro';
    try{localStorage.setItem('remarcador.tema',raiz.dataset.tema)}catch(e){}
    pintarTema();
  };
  sis.addEventListener('change',pintarTema);pintarTema();

  /* ---------- Navegación e inicio ---------- */
  function ir(v){
    ['mes','resultado','historial','ajustes'].forEach(function(x){$('v-'+x).hidden=x!==v});
    if(v==='ajustes')$('ajustes').setAttribute('aria-current','page');else $('ajustes').removeAttribute('aria-current');
    document.querySelectorAll('nav button').forEach(function(b){if(b.dataset.ir===v)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
    pintarBanda();
    if(v==='mes')pintarMedidores();
    if(v==='ajustes')pintarAjustes();
    if(v==='resultado')pintarResultado();
    if(v==='historial')pintarHistorial();
    scrollTo(0,0);
  }
  document.querySelectorAll('nav button').forEach(function(b){b.onclick=function(){abierto=null;ir(b.dataset.ir)}});
  document.querySelectorAll('[data-nombre]').forEach(function(e){e.textContent=APP_NAME});
  document.querySelectorAll('[data-version]').forEach(function(e){e.textContent='Versión '+APP_VERSION});
  pintarHogarActual();pintarMes();ir('mes');
  setTimeout(function(){var s=$('splash');s.classList.add('fuera');setTimeout(function(){s.remove();if(primera)pedirHogar()},450)},1500);
  if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('sw.js?v='+APP_VERSION).catch(function(){})});
})();
