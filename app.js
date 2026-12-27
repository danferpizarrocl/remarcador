var APP_NAME=document.title,APP_VERSION='0.2';
(function(){
  'use strict';
  var CLAVE='remarcador.datos',MIN=2,$=function(id){return document.getElementById(id)};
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
  function cargar(){
    try{var d=JSON.parse(localStorage.getItem(CLAVE));if(d&&d.actual&&d.historial)return d}catch(e){}
    return {actual:{mes:mesHoy(),kwh:null,elec:null,total:null,cargos:{},medidores:[medidor(1),medidor(2)]},historial:[]};
  }
  var datos=cargar();
  function guardar(){
    try{localStorage.setItem(CLAVE,JSON.stringify(datos));return true}
    catch(e){avisar('No se pudo guardar en este celular');return false}
  }

  /* ---------- Utilidades ---------- */
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})}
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
  function conectar(inp,obj,prop,tipo){
    var leer=tipo==='pesos'?Calc.leerPesos:Calc.leerKwh,fmt=tipo==='pesos'?P:K;
    var poner=function(){inp.value=obj[prop]==null?'':fmt(obj[prop])};
    poner();
    inp.oninput=function(){obj[prop]=leer(inp.value);guardar();resumenMes()};
    inp.onblur=poner;
    inp.onfocus=function(){inp.select()};
  }

  /* ---------- Mes ---------- */
  function pintarMes(){
    var a=datos.actual;
    $('mes').value=a.mes;
    $('mes').onchange=function(){if(/^\d{4}-\d{2}$/.test(this.value)){a.mes=this.value;guardar()}else this.value=a.mes};
    conectar($('kwh'),a,'kwh','kwh');conectar($('elec'),a,'elec','pesos');conectar($('total'),a,'total','pesos');
    $('cargos').innerHTML=Calc.CARGOS.map(function(c){
      return '<label class="campo"><span>'+c.label+' ($)</span>'+(c.ayuda?'<small>'+c.ayuda+'</small>':'')+
        '<input data-c="'+c.id+'" inputmode="numeric" autocomplete="off" placeholder="0 si no viene"></label>'}).join('');
    $('cargos').querySelectorAll('input').forEach(function(i){conectar(i,a.cargos,i.dataset.c,'pesos')});
    pintarMedidores();
  }
  function pintarMedidores(){
    var a=datos.actual,caja=$('medidores');
    caja.innerHTML=a.medidores.map(function(m,i){
      return '<div class="tarjeta" data-i="'+i+'"><div class="cab"><input class="nombre" maxlength="30" autocomplete="off" aria-label="Nombre del remarcador '+(i+1)+'">'+
        (a.medidores.length>MIN?'<button class="quitar">Quitar</button>':'')+'</div><div class="par">'+
        '<label class="campo"><span>Lectura anterior</span><input class="ant" inputmode="decimal" autocomplete="off" placeholder="0"></label>'+
        '<label class="campo"><span>Lectura actual</span><input class="act" inputmode="decimal" autocomplete="off" placeholder="0"></label></div>'+
        '<p class="estado" role="status"></p></div>'}).join('');
    caja.querySelectorAll('.tarjeta').forEach(function(t){
      var i=+t.dataset.i,m=a.medidores[i],n=t.querySelector('.nombre'),q=t.querySelector('.quitar');
      n.value=m.nombre;
      n.oninput=function(){m.nombre=n.value.trim()||'Remarcador '+(i+1);guardar()};
      n.onblur=function(){n.value=m.nombre};
      conectar(t.querySelector('.ant'),m,'anterior','kwh');conectar(t.querySelector('.act'),m,'actual','kwh');
      if(q)q.onclick=function(){confirmar('¿Quitar "'+m.nombre+'" y sus lecturas? Los meses guardados no cambian.','Quitar',function(){
        a.medidores.splice(a.medidores.indexOf(m),1);guardar();pintarMedidores()})};
    });
    resumenMes();
  }
  function resumenMes(){
    var a=datos.actual,r=Calc.calcular(a),f=[];
    if(r.costoKwh!=null)f.push(['Costo por kWh',P(r.costoKwh,2)]);
    if(r.comunes!=null&&r.comunes>=0){f.push(['Servicios comunes',P(r.comunes)]);f.push(['Cada uno (entre '+a.medidores.length+')',P(r.comunesCadaUno)])}
    $('resBoleta').innerHTML=filasHtml(f);
    var e=$('resDetalle');
    var nF=r.cargosFaltan.length;
    if(r.comunes==null||r.comunes<0||nF===Calc.CARGOS.length){e.textContent='';e.className='estado'}
    else if(nF){e.className='estado';e.textContent='Detalle: '+(nF===1?'falta 1 cargo':'faltan '+nF+' cargos')+' por llenar.'}
    else{
      var ok=r.detalleDif===0;e.className='estado '+(ok?'ok':'mal');
      e.textContent=ok?'El detalle suma '+P(r.detalle)+' y cuadra con los servicios comunes: OK 👍'
        :'El detalle suma '+P(r.detalle)+' y los servicios comunes son '+P(r.comunes)+': hay '+P(Math.abs(r.detalleDif))+' de diferencia. Deben cuadrar.';
    }
    document.querySelectorAll('#medidores .tarjeta').forEach(function(t,i){
      var o=r.medidores[i],s=t.querySelector('.estado');
      s.className='estado'+(o.menor?' mal':'');
      s.textContent=o.consumo==null?'':o.menor?'La lectura actual es menor que la anterior. Revísala.':'Consumo: '+K(o.consumo)+' kWh';
    });
  }
  $('agregar').onclick=function(){
    var a=datos.actual,n=a.medidores.length+1;
    while(a.medidores.some(function(m){return m.nombre==='Remarcador '+n}))n++;
    a.medidores.push(medidor(n));guardar();pintarMedidores();
    $('medidores').lastElementChild.scrollIntoView({block:'center'});
  };
  $('verResultado').onclick=function(){ir('resultado')};

  /* ---------- Resultado ---------- */
  function resultadoHtml(d,r){
    var e=Imagen.estado(r);
    return '<div class="tarjeta">'+dl([['Total de la boleta',P(d.total)],['Costo por kWh',P(r.costoKwh,2)],['Servicios comunes',P(r.comunes)],
        ['Consumo de la boleta',K(d.kwh)+' kWh'],['Consumo de los remarcadores',K(r.kwhRemarcadores)+' kWh'],['Total remarcadores',P(r.totalRemarcadores),1]])+
      '<p class="estado '+(e.ok?'ok':'mal')+'">'+esc(e.texto)+'</p><button class="btn" data-img="todos">Compartir resumen</button></div>'+
      r.medidores.map(function(o,i){
        return '<div class="tarjeta"><h3>'+esc(o.nombre)+'</h3>'+dl([['Lecturas',K(o.anterior)+' → '+K(o.actual)],['Consumo',K(o.consumo)+' kWh'],
          ['Pago por consumo',P(o.pagoKwh)],['Servicios comunes',P(o.comunes)],['Total del mes',P(o.total),1]])+
          '<button class="btn sec" data-img="'+i+'">Compartir este remarcador</button></div>'}).join('');
  }
  function conectarImagenes(caja,d,r){
    caja.querySelectorAll('[data-img]').forEach(function(b){b.onclick=function(){
      var k=b.dataset.img,mes=mesTexto(d.mes),uno=k==='todos'?null:r.medidores[+k];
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
    var t='<h2>'+mesTexto(a.mes)+'</h2>';
    if(!r.completo){
      v.innerHTML=t+'<div class="tarjeta">'+(r.errores.length?'<strong class="mal">Hay que corregir</strong><ul class="falta">'+r.errores.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>':'')+
        (r.falta.length?'<strong>Falta ingresar</strong><ul class="falta">'+r.falta.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul>':'')+
        '<button class="btn" id="volver">Completar datos</button></div>';
      $('volver').onclick=function(){ir('mes')};return;
    }
    v.innerHTML=t+resultadoHtml(a,r)+'<button class="btn" id="nuevoMes">Guardar y empezar nuevo mes</button>';
    conectarImagenes(v,a,r);
    $('nuevoMes').onclick=function(){
      var ya=datos.historial.some(function(h){return h.mes===a.mes});
      confirmar(mesTexto(a.mes)+' quedará en el historial'+(ya?' y reemplazará al que ya estaba guardado':'')+
        '. Las lecturas actuales pasarán a ser las anteriores y la boleta quedará en blanco.','Guardar y empezar',nuevoMes);
    };
  }
  function nuevoMes(){
    var antes=JSON.stringify(datos),a=datos.actual;
    datos.historial=datos.historial.filter(function(h){return h.mes!==a.mes});
    datos.historial.push(a);
    datos.historial.sort(function(x,y){return x.mes<y.mes?1:-1});
    datos.actual={mes:mesSiguiente(a.mes),kwh:null,elec:null,total:null,cargos:{},
      medidores:a.medidores.map(function(m){return {id:m.id,nombre:m.nombre,anterior:m.actual,actual:null}})};
    if(!guardar()){datos=JSON.parse(antes);ir('resultado');return}
    pintarMes();ir('mes');avisar(mesTexto(a.mes)+' guardado en el historial');
  }

  /* ---------- Historial ---------- */
  function pintarHistorial(){
    var v=$('v-historial'),h=datos.historial.find(function(x){return x.mes===abierto});
    if(h){
      var r=Calc.calcular(h,true);
      v.innerHTML='<h2>'+mesTexto(h.mes)+'</h2>'+resultadoHtml(h,r)+'<button class="btn sec" id="atras">Volver al historial</button><button class="btn borrar" id="borrar">Borrar este mes</button>';
      conectarImagenes(v,h,r);
      $('atras').onclick=function(){abierto=null;ir('historial')};
      $('borrar').onclick=function(){confirmar('¿Borrar '+mesTexto(h.mes)+' del historial? No se puede recuperar.','Borrar',function(){
        datos.historial.splice(datos.historial.indexOf(h),1);guardar();abierto=null;ir('historial')})};
      return;
    }
    v.innerHTML='<h2>Historial</h2>'+(datos.historial.length?datos.historial.map(function(x){
      return '<button class="tarjeta fila" data-mes="'+x.mes+'"><span>'+mesTexto(x.mes)+'</span><b>'+P(x.total)+'</b></button>'}).join('')
      :'<p class="nota">Aquí aparecerán los meses que guardes desde Resultado.</p>');
    v.querySelectorAll('[data-mes]').forEach(function(b){b.onclick=function(){abierto=b.dataset.mes;ir('historial')}});
  }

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
    ['mes','resultado','historial'].forEach(function(x){$('v-'+x).hidden=x!==v});
    document.querySelectorAll('nav button').forEach(function(b){if(b.dataset.ir===v)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
    if(v==='resultado')pintarResultado();
    if(v==='historial')pintarHistorial();
    scrollTo(0,0);
  }
  document.querySelectorAll('nav button').forEach(function(b){b.onclick=function(){abierto=null;ir(b.dataset.ir)}});
  document.querySelectorAll('[data-nombre]').forEach(function(e){e.textContent=APP_NAME});
  document.querySelectorAll('[data-version]').forEach(function(e){e.textContent='Versión '+APP_VERSION});
  pintarMes();ir('mes');
  setTimeout(function(){var s=$('splash');s.classList.add('fuera');setTimeout(function(){s.remove()},450)},1500);
  if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('sw.js?v='+APP_VERSION).catch(function(){})});
})();
