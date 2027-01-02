var APP_NAME=document.title,APP_VERSION='4.6';
(function(){
  'use strict';
  var CLAVE='remarcador.hogares',CLAVE_VIEJA='remarcador.datos',MAX=30,$=function(id){return document.getElementById(id)};
  var P=Calc.pesos,K=Calc.kwh,abierto=null,archivo=null;

  /* ---------- Datos ---------- */
  function nuevoId(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
  function base(pri){return pri?'Casa interior ':'Remarcador '}
  function medidor(n,pri){return {id:nuevoId(),nombre:base(pri)+n,anterior:null,actual:null}}
  function mesHoy(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)}
  function mesSiguiente(m){var p=m.split('-').map(Number);return p[1]===12?(p[0]+1)+'-01':p[0]+'-'+('0'+(p[1]+1)).slice(-2)}
  function mesTexto(m){
    var p=m.split('-'),n=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    return n[p[1]-1]+' '+p[0];
  }
  /* "07 nov – 09 dic 2026". Solo se muestra si corresponde al mes elegido. */
  function periodoTexto(p){
    var n=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],a=p.desde.split('-'),b=p.hasta.split('-');
    return a[2]+' '+n[a[1]-1]+(a[0]!==b[0]?' '+a[0]:'')+' – '+b[2]+' '+n[b[1]-1]+' '+b[0];
  }
  function periodoDe(d){return d.periodo&&d.periodo.hasta.slice(0,7)===d.mes?periodoTexto(d.periodo):''}
  /* Medidor principal: el de la compañía, que mide el total. Se lee de la boleta. */
  function medidorKwh(m){return m&&m.actual!=null&&m.anterior!=null?(m.actual-m.anterior)*(m.cte||1):null}
  function medidorAviso(m,kwh){
    var k=medidorKwh(m);
    return k==null||kwh==null||k===kwh?'':'Las lecturas del medidor principal dan '+K(k)+' kWh, pero la boleta dice '+K(kwh)+' kWh. Revísalas.';
  }
  /* Casa principal: 'no' tiene remarcador (paga el resto), 'si' tiene, 'nohay' o '' si todavía no se ha dicho. */
  function tipoPrincipal(a){return a.principal?'no':a.casaRem?'si':a.sinPrincipal?'nohay':''}
  function ponerPrincipal(a,t,id){
    a.principal=t==='no';delete a.casaRem;delete a.sinPrincipal;delete a.reparto;
    if(t==='si')a.casaRem=id||a.medidores[0].id;
    if(t==='nohay')a.sinPrincipal=true;
  }
  /* Nombre de fábrica del remarcador que está en el lugar i. */
  function nombreBase(a,i){
    if(a.medidores[i]&&a.medidores[i].id===a.casaRem)return 'Casa principal';
    var antes=a.casaRem&&a.medidores.findIndex(function(m){return m.id===a.casaRem})<i?0:1;
    return base(a.principal||a.casaRem)+(i+antes);
  }
  function hogar(nombre,n,pri){
    var m=[];for(var i=1;i<=n;i++)m.push(medidor(i,pri==='no'));
    var h={id:nuevoId(),nombre:nombre,actual:{mes:mesHoy(),kwh:null,elec:null,total:null,cargos:{},otros:[],medidores:m},historial:[]};
    ponerPrincipal(h.actual,m.length?pri:'');
    if(pri==='si')m.forEach(function(x,i){x.nombre=nombreBase(h.actual,i)});
    return h;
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
  function claseMarca(m){return m?' class="capsula'+(m==='menos'?' menos':'')+'"':''}
  function filasHtml(f){return f.map(function(x){return '<div'+(x[2]?' class="suma"':'')+'><dt>'+esc(x[0])+'</dt><dd'+claseMarca(x[3])+'>'+esc(x[1])+'</dd></div>'}).join('')}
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
    pintarBoletaGuardada();
    var a=datos.actual;
    $('mes').value=a.mes;
    $('mes').onchange=function(){if(/^\d{4}-\d{2}$/.test(this.value)){a.mes=this.value;guardar()}else this.value=a.mes};
    pintarCliente();
    conectar($('kwh'),a,'kwh','kwh');conectar($('elec'),a,'elec','pesos');conectar($('total'),a,'total','pesos');
    $('cargos').innerHTML=Calc.CARGOS.map(function(c){
      return '<label class="campo"><span>'+ic(ICONO[c.id])+c.label+' ($)</span>'+(c.ayuda?'<small>'+c.ayuda+'</small>':'')+
        '<input data-c="'+c.id+'" inputmode="numeric" autocomplete="off" placeholder="0 si no viene"></label>'}).join('');
    $('cargos').querySelectorAll('input').forEach(function(i){conectar(i,a.cargos,i.dataset.c,'pesos')});
    recoger();pintarOtros();pintarMedidores();
  }
  /* Con la boleta completa y cuadrada, sus datos quedan recogidos en lo importante; se despliegan para revisarlos.
     Nunca se recoge sola mientras se escribe: solo al entrar a Mes o al confirmar una boleta. */
  var plegada=true,editable=false;
  /* Una boleta leída y confirmada ya no se modifica: si hay un error, se carga de nuevo. La escrita a mano, la simulación y un mes guardado que se corrige se editan aquí mismo. */
  function confirmada(){return !!(datos.actual.confirmada||datos.actual.periodo)}
  function recoger(){plegada=true;editable=simulando||!!datos.pausa||!confirmada()}
  function pintarPlegada(lista){
    var a=datos.actual;if(!lista){plegada=false;editable=true}
    $('boletaCorta').hidden=!plegada;$('oAMano').hidden=plegada;$('boletaDatos').hidden=plegada;
    $('cortaKwh').textContent=K(a.kwh)+' kWh';$('cortaTotal').textContent=P(a.total);
    $('boletaDatos').disabled=!editable;
    $('notaBloqueo').hidden=editable;
    /* El mes sale de la boleta leída; solo se elige al escribirla a mano. */
    var elegir=!confirmada()&&!datos.pausa;$('campoMes').hidden=!elegir;
    $('tituloBoleta').textContent='Boleta'+(elegir&&!plegada?'':' de '+mesTexto(a.mes).toLowerCase());
    var b=$('plegarBoleta');b.hidden=!lista;b.setAttribute('aria-expanded',!plegada);b.classList.toggle('abierto',!plegada);
    b.innerHTML=ic('flecha')+(plegada?'Ver todos los datos':'Ocultar los datos');
  }
  $('plegarBoleta').onclick=function(){
    if(plegada)plegada=false;else recoger();
    pintarPlegada(true);
    if(plegada){$('boletaMes').scrollIntoView({block:'start'});scrollBy(0,-60)}
  };

  /* ---------- ¿La boleta es de esta casa? Se compara el N° de cliente; si la boleta no lo trae (foto), el del medidor. ---------- */
  function digitos(t){return String(t||'').replace(/\D/g,'').slice(0,12)}
  function igualNum(x,y){return !!x&&!!y&&String(x).replace(/^0+/,'')===String(y).replace(/^0+/,'')}
  function medidorDe(h){
    var m=[h.actual,h.pausa].concat(h.historial).find(function(x){return x&&x.medidor&&x.medidor.n});
    return m?m.medidor.n:null;
  }
  /* En una foto se puede leer mal un dígito: solo cuenta como distinto si cambian varios. */
  function muyDistinto(x,y){
    if(!x||!y||x.length!==y.length)return false;
    var d=0;for(var i=0;i<x.length;i++)if(x[i]!==y[i])d++;return d>2;
  }
  function deOtraCasa(b){
    if(simulando)return null;
    var otras=todo.hogares.filter(function(h){return h!==datos}),mio;
    if(b.cliente){
      if(igualNum(b.cliente,datos.cliente))return null;
      var o=otras.find(function(h){return igualNum(h.cliente,b.cliente)});
      return o||datos.cliente?{que:'cliente',leido:b.cliente,mio:datos.cliente,otra:o}:null;
    }
    var n=b.medidor&&b.medidor.n;mio=medidorDe(datos);
    if(!n||igualNum(n,mio))return null;
    var c=otras.find(function(h){return igualNum(medidorDe(h),n)});
    return c||muyDistinto(n,mio)?{que:'medidor',leido:n,mio:mio,otra:c}:null;
  }
  var pendiente=null;
  /* alCrear(casa) sigue con la boleta en la casa nueva; alCancelar la descarta. */
  function avisarOtraCasa(x,mano,alCrear,alCancelar){
    var d=$('dlgCliente'),crear=false,n=esc(datos.nombre);
    $('cliCuerpo').innerHTML=ic('alerta').replace('class="ic"','class="ic alerta"')+'<h2 id="cliTitulo">'+(x.otra?'Esta boleta es de otra casa':'Esta boleta no es de '+n)+'</h2><p>El número de '+x.que+' no coincide.</p>'+
      '<dl class="datos"><div><dt>'+(mano?'El que escribiste':'El de la boleta')+'</dt><dd class="mal">'+esc(x.leido)+'</dd></div><div><dt>El de '+n+'</dt><dd>'+(x.mio?esc(x.mio):'Sin número')+'</dd></div>'+
      (x.otra?'<div class="suma"><dt>Ya está en</dt><dd>'+esc(x.otra.nombre)+'</dd></div>':'')+'</dl>'+
      (x.otra?'':'<p class="nota">'+(x.que==='cliente'?'¿Te cambiaron el número? Corrígelo en Ajustes.':'¿Te cambiaron el medidor? Sube la boleta en PDF.')+'</p><button class="btn" id="cliCrear">'+ic('mas')+'Crear casa nueva</button>')+
      '<button class="btn'+(x.otra?'':' sec')+'" id="cliNo">Cancelar</button>';
    if(!x.otra)$('cliCrear').onclick=function(){crear=true;pendiente={cliente:x.que==='cliente'?x.leido:null,seguir:alCrear,cancelar:alCancelar};d.close();pedirHogar()};
    $('cliNo').onclick=function(){d.close()};
    d.onclose=function(){if(!crear)alCancelar()};
    d.showModal();
  }
  function comprobarBoleta(b){
    /* En una foto puede leerse mal un dígito: si la casa ya tiene número y se parece, es el mismo; si no tiene, se compara al confirmarlo. */
    if(b.ocr&&b.cliente&&datos.cliente&&!muyDistinto(b.cliente,datos.cliente)&&!todo.hogares.some(function(h){return h!==datos&&igualNum(h.cliente,b.cliente)}))
      b.cliente=b.cliente.length===datos.cliente.length?datos.cliente:null;
    var x=deOtraCasa(b.ocr&&b.cliente&&!datos.cliente?{}:b);
    if(!x){revisar(b);return}
    avisarOtraCasa(x,false,function(){revisar(b)},function(){b.vistas.forEach(function(c){c.width=c.height=0})});
  }
  function pintarCliente(){
    var a=datos.actual,c=$('cliente');
    /* Con el número de la casa ya confirmado, aquí solo se muestra, como los otros datos importantes; se corrige en Ajustes. */
    var fijo=!simulando&&!!datos.cliente&&!datos.clienteNuevo;
    c.value=(fijo?datos.cliente:a.cliente)||'';c.disabled=fijo;
    $('campoCliente').hidden=fijo;$('clienteFijo').hidden=!fijo;$('cortaCliente').textContent=c.value;
    c.onchange=function(){
      var v=digitos(c.value),x;c.value=v;
      if(!v){delete a.cliente;guardar();return}
      /* Mientras sea el primer número de la casa y se haya escrito aquí, corregirlo no es una boleta equivocada. */
      if(datos.clienteNuevo&&!todo.hogares.some(function(h){return h!==datos&&igualNum(h.cliente,v)}))datos.cliente=v;
      x=deOtraCasa({cliente:v});
      if(!x){a.cliente=v;if(!simulando&&!datos.cliente){datos.cliente=v;datos.clienteNuevo=true}guardar();return}
      avisarOtraCasa(x,true,function(){a=datos.actual;a.cliente=v;guardar();pintarCliente()},function(){delete a.cliente;guardar();if(datos.actual===a)c.value=''});
      /* En la casa que se deja, el campo queda como si no se hubiera escrito. */
      delete a.cliente;guardar();
    };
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
        '<p class="estado" role="status"></p><div class="zonaFoto"></div></div>'}).join('');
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
    pintarDibMes(r);pintarPlegada(r.boletaLista);pintarQuedan(a,r);
    $('borrarMes').hidden=simulando||!!datos.pausa||vacia(a)&&!a.cliente&&!a.medidores.some(function(m){return m.actual!=null||m.anterior!==anteriorDe(m)});
    var espera=r.boletaLista?null:'Se desbloquea cuando la boleta esté completa y cuadre.';
    document.querySelectorAll('#medidores .tarjeta').forEach(function(t,i){
      var o=r.medidores[i],s=t.querySelector('.estado'),cerrado=!!espera;
      t.classList.toggle('bloqueado',cerrado);
      t.querySelector('.act').disabled=cerrado;t.querySelector('.ant').disabled=cerrado||!!t.querySelector('.viene');
      s.className='estado'+(o.menor&&!cerrado?' mal':'');pintarFotoRem(t.querySelector('.zonaFoto'),a.medidores[i],cerrado);
      if(cerrado)s.innerHTML=ic('candado')+esc(espera);
      else s.textContent=o.consumo==null?'':o.menor?'La lectura actual es menor que la anterior. Revísala.':'Consumo: '+K(o.consumo)+' kWh';
      if(!espera&&(o.consumo==null||o.menor))espera='Se desbloquea al completar '+o.nombre+'.';
    });
  }
  /* La lectura anterior que corresponde: la del último mes guardado; sin historial, ninguna. */
  function anteriorDe(m){
    var o=datos.historial[0]&&datos.historial[0].medidores.find(function(x){return x.id===m.id});
    return o&&o.actual!=null?o.actual:null;
  }
  /* Deja el mes como recién empezado. La casa, sus remarcadores y los meses guardados no se tocan. */
  $('borrarMes').onclick=function(){
    var a=datos.actual,suyas=a.medidores.some(function(m){return m.anterior!=null&&m.anterior!==anteriorDe(m)});
    confirmar('¿Borrar todo lo que ingresaste en '+mesTexto(a.mes).toLowerCase()+'?\n\nSe borran:\n• Los datos de la boleta\n• Las lecturas actuales'+(suyas?'\n• Las lecturas anteriores que escribiste':'')+'\n\nTus meses guardados y tus remarcadores no cambian.','Borrar todo',function(){
      var antes=JSON.stringify(datos),u=datos.historial[0];
      if(a.reparto&&a.reparto.antes!=null)ponerPrincipal(a,a.reparto.antes);
      /* Si el número de la casa salió de esta misma boleta y no hay meses guardados, también se olvida: podía ser la boleta equivocada. */
      if(!u&&a.cliente&&igualNum(a.cliente,datos.cliente)){delete datos.cliente;delete datos.clienteNuevo;delete datos.titular}
      ['reparto','periodo','confirmada','cliente','titular'].forEach(function(k){delete a[k]});
      a.mes=u?mesSiguiente(u.mes):mesHoy();a.kwh=a.elec=a.total=null;a.cargos={};a.otros=[];a.medidor=a.medidor&&a.medidor.n&&u?{n:a.medidor.n}:null;
      a.medidores.forEach(function(m){m.anterior=anteriorDe(m);m.actual=null;delete m.libre;delete m.foto});
      if(!guardar()){var v=JSON.parse(antes);Object.keys(datos).forEach(function(k){delete datos[k]});Object.assign(datos,v);pintarMes();return}
      olvidarBoletas(clavesMes());pintarMes();scrollTo(0,0);avisar('Listo, puedes empezar de nuevo');
    });
  };
  /* Los kWh de la boleta que van quedando a medida que se escriben las lecturas. */
  function pintarQuedan(a,r){
    var q=$('quedan'),l=r.medidores.filter(function(o){return !o.principal}),van=l.filter(function(o){return o.consumo!=null&&!o.menor});
    q.hidden=!r.boletaLista;if(q.hidden)return;
    var suma=van.reduce(function(s,o){return s+o.consumo},0),queda=Math.round((a.kwh-suma)*1e6)/1e6,todos=van.length===l.length;
    q.className=queda<0||todos&&queda&&!a.principal?'mal':todos?'ok':'';
    q.querySelector('span').textContent=queda<0?'Se pasa de la boleta por':!todos?'Quedan':a.principal?'Para la casa principal':queda?'Faltan por asignar':'Cuadra con la boleta: OK 👍';
    q.querySelector('b').textContent=todos&&!queda&&!a.principal?'':K(Math.abs(queda))+' kWh';
    /* La barra parte llena y se va vaciando; al cuadrar o pasarse se llena de color. */
    q.querySelector('u').style.width=(queda>0?queda/a.kwh*100:100)+'%';
  }
  /* ---------- Dibujo de la instalación ---------- */
  function pintarDibMes(r){
    var a=datos.actual,libre=r.boletaLista;
    var ns=a.medidores.map(function(m,i){
      var o=r.medidores[i],lista=o.consumo!=null&&!o.menor,n={n:m.nombre,i:i,p:o.casa,i2:o.casa,e:lista?'ok':libre?'toca':'espera',a:o.menor?'Revisar':lista?K(o.consumo)+' kWh':libre?'Falta lectura':'Bloqueado'};
      if(!lista)libre=false;
      return n;
    });
    if(a.principal){var p=r.medidores.find(function(o){return o.principal});ns.push({n:'Casa principal',p:true,a:p?K(p.consumo)+' kWh':'El resto'})}
    $('dibMes').innerHTML=Instalacion.dibujar([a.kwh>0?K(a.kwh)+' kWh':'Falta la boleta',a.total!=null?P(a.total):''],ns);
    var av=medidorAviso(a.medidor,a.kwh);if(av)$('dibMes').insertAdjacentHTML('beforeend','<p class="estado mal">'+esc(av)+'</p>');
  }
  function irAMedidor(e){
    var g=e.target.closest('[data-med]');if(!g)return;
    var t=document.querySelectorAll('#medidores .tarjeta')[+g.dataset.med],i=t.querySelector('.ant:enabled')&&!t.querySelector('.ant').value?t.querySelector('.ant'):t.querySelector('.act');
    if(!i.disabled)i.focus({preventScroll:true});
    t.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  }
  $('dibMes').onclick=irAMedidor;
  $('dibMes').onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();irAMedidor(e)}};

  $('agregarOtro').onclick=function(){
    datos.actual.otros.push({nombre:'',monto:null,resta:true});guardar();pintarOtros();resumenMes();
    $('otros').lastElementChild.querySelector('.que').focus();
  };

  /* ---------- Foto de la lectura: se lee, se compara y se confirma, como la boleta ---------- */
  /* m.foto guarda la lectura confirmada: si después se cambia, deja de valer. La foto se borra al guardar el mes. */
  var miniaturas={},remActual=null;
  function claveFoto(m){return claveBoleta()+'|'+m.id}
  function pintarFotoRem(z,m,cerrado){
    var ok=!cerrado&&m.foto!=null&&m.foto===m.actual,e=cerrado?'no':ok?'ok'+m.foto+'|'+m.serie:'pide';
    if(z.dataset.e===e)return;z.dataset.e=e;z.innerHTML='';if(cerrado)return;
    var b=document.createElement('button');b.type='button';z.appendChild(b);
    if(!ok){b.className='btn sec fotoRem';b.innerHTML=ic('camara')+'<span>Foto de la lectura</span>';b.onclick=function(){pedirFotoRem(m,b)};return}
    b.className='conFoto';b.innerHTML='<img alt=""><span><b>✓ Confirmada con foto</b>'+(m.serie?'Medidor N° '+esc(m.serie):'')+'</span><u>Ver</u>';
    traerFoto(m).then(function(u){if(u)b.querySelector('img').src=u;else b.querySelector('img').hidden=true});
    b.onclick=function(){traerFoto(m).then(function(u){if(u)confirmarLectura(m,u,null);else pedirFotoRem(m,b)})};
  }
  function traerFoto(m){
    var k=claveFoto(m);if(miniaturas[k])return Promise.resolve(miniaturas[k]);
    if(simulando)return Promise.resolve(null);
    return Boletas.traer(k).then(function(x){return x?miniaturas[k]=URL.createObjectURL(new Blob([x.datos],{type:x.tipo})):null}).catch(function(){return null});
  }
  function soltarFotos(claves){claves.forEach(function(k){if(miniaturas[k]){URL.revokeObjectURL(miniaturas[k]);delete miniaturas[k]}})}
  function pedirFotoRem(m,b){remActual={m:m,b:b};$('fotoRemTitulo').textContent='Foto de '+m.nombre;$('dlgFotoRem').showModal()}
  $('cancelarFotoRem').onclick=function(){$('dlgFotoRem').close()};
  $('remCamara').onclick=function(){$('archivoRemCamara').click()};
  $('remGaleria').onclick=function(){$('archivoRemGaleria').click()};
  $('archivoRemCamara').onchange=$('archivoRemGaleria').onchange=function(){
    var f=this.files[0],m=remActual.m,s=remActual.b.querySelector('span'),d=datos,a=datos.actual;this.value='';if(!f)return;
    function di(t){if(s&&s.isConnected&&!s.closest('.conFoto'))s.textContent=t}
    $('dlgFotoRem').close();remActual.b.disabled=true;var bt=remActual.b;di('Preparando…');
    Foto.numeros(f,function(p){di(p==null?'Preparando…':'Leyendo '+p+'%')}).then(function(r){
      return new Promise(function(si){r.foto.toBlob(function(x){si(x)},'image/jpeg',.85)}).then(function(x){
        if(datos!==d||datos.actual!==a||a.medidores.indexOf(m)<0)return;
        confirmarLectura(m,URL.createObjectURL(x),Foto.elegir(r.lista,{anterior:m.anterior,tope:a.kwh,serie:m.serie}),x);
      });
    }).catch(function(e){avisar(e&&e.aviso||'No se pudo abrir esa foto. Inténtalo de nuevo.')}).then(function(){bt.disabled=false;di('Foto de la lectura')});
  };
  /* leido = lo que se propone desde la foto; null al volver a ver una ya confirmada. */
  function confirmarLectura(m,url,leido,foto){
    var d=$('dlgLectura'),hecho=false,otro=leido&&m.serie&&leido.serie&&!igualNum(leido.serie,m.serie)&&muyDistinto(leido.serie,m.serie);
    var lec=leido&&leido.lectura!=null?leido.lectura:m.actual,ser=m.serie||leido&&leido.serie||'';
    var hay=leido&&(leido.lectura!=null||!m.serie&&leido.serie),falta=leido&&leido.lectura==null;
    $('lecCuerpo').innerHTML='<h2 id="lecTitulo">'+ic('camara')+esc(m.nombre)+'</h2>'+
      '<p class="nota leido">'+(!leido?'Lectura confirmada con esta foto.':falta?(hay?'Leí el N° de medidor, pero no la lectura. Escríbela mirando la foto.':m.anterior==null?'Escribe la lectura mirando la foto. Sin la lectura anterior no puedo reconocerla.':'No pude leer la lectura. Escríbela mirando la foto.'):'Esto leí en la foto. Compáralo y corrige si algo no calza.')+'</p>'+
      '<button type="button" id="lecFoto" aria-label="Acercar la foto"><img alt="Foto de '+esc(m.nombre)+'"></button><div><p class="nota centro">Toca la foto para acercarla</p>'+
      (otro?'<p class="estado mal">En la foto leí el N° '+esc(leido.serie)+' y este remarcador tiene el '+esc(m.serie)+'. ¿Es la foto correcta?</p>':'')+
      '<div class="par"><label class="campo"><span>Lectura actual</span><input id="lecActual" inputmode="decimal" autocomplete="off" placeholder="0"></label>'+
      '<label class="campo"><span>N° de medidor</span><input id="lecSerie" maxlength="20" autocomplete="off" placeholder="Opcional"></label></div>'+
      '<p class="estado mal" id="lecError" role="alert"></p>'+
      '<button class="btn" id="lecSi">'+ic('listo')+'Sí, está bien</button><button class="btn sec" id="lecOtra">'+ic('camara')+'Sacar otra foto</button><button class="btn sec" id="lecNo">'+(leido?'Cancelar':'Cerrar')+'</button></div>';
    var f=$('lecFoto'),im=f.querySelector('img'),i=$('lecActual'),s=$('lecSerie');im.src=url;
    i.value=lec==null?'':K(lec);s.value=ser;
    f.onclick=function(e){
      var r=f.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height,c=f.classList.toggle('cerca');
      if(c&&e.detail){f.scrollLeft=x*f.scrollWidth-r.width/2;f.scrollTop=y*f.scrollHeight-r.height/2}
    };
    i.onblur=function(){var v=Calc.leerKwh(i.value);if(v!=null)i.value=K(v)};
    $('lecSi').onclick=function(){
      var v=Calc.leerKwh(i.value),n=s.value.trim(),e=$('lecError'),o=n&&datos.actual.medidores.find(function(x){return x!==m&&x.serie&&igualNum(x.serie,n)});
      e.textContent=v==null?'Escribe la lectura que se ve en la foto.':m.anterior!=null&&v<m.anterior?'Es menor que la lectura anterior ('+K(m.anterior)+'). Revísala.':o?'Ese N° de medidor es de '+o.nombre+'. Revisa si la foto es la correcta.':'';
      if(e.textContent)return;
      m.actual=v;m.foto=v;if(n)m.serie=n;else delete m.serie;
      hecho=true;
      var k=claveFoto(m),sim=simulando;
      function listo(){pintarMedidores()}
      if(foto){soltarFotos([k]);miniaturas[k]=url;
        if(!sim)foto.arrayBuffer().then(function(b){return Boletas.poner(k,{tipo:'image/jpeg',datos:b})}).catch(function(){avisar('La lectura quedó confirmada, pero la foto no se pudo guardar.')})}
      guardar();d.close();listo();
    };
    $('lecOtra').onclick=function(){d.close();pedirFotoRem(m,document.querySelector('#medidores [data-i="'+datos.actual.medidores.indexOf(m)+'"] .zonaFoto button'))};
    $('lecNo').onclick=function(){d.close()};
    d.onclose=function(){if(foto&&!hecho)URL.revokeObjectURL(url);$('lecCuerpo').innerHTML=''};
    d.showModal();document.activeElement.blur();
  }

  /* Enter (o "Listo" en el teclado del celular) termina de escribir y esconde el teclado. */
  function seEscribe(x){return x.tagName==='INPUT'&&!/^(file|radio|checkbox|button)$/.test(x.type)}
  document.addEventListener('focusin',function(e){if(seEscribe(e.target))e.target.enterKeyHint='done'});
  document.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.isComposing&&seEscribe(e.target)){e.preventDefault();e.target.blur()}});

  /* ---------- Subir boleta ---------- */
  var leida=null,visor=Visor.crear();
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
    var f=this.files[0];this.value='';if(f)leerPdf(f,comprobarBoleta);
  };
  function leerPdf(f,alLeer){
    var l=leyendo($('subir'),'Leyendo…');
    Boleta.leer(f).then(function(b){b.original=originalDe(f,'application/pdf');return alLeer(b)},function(e){avisar(e.aviso)}).then(l.listo);
  }
  $('archivoCamara').onchange=$('archivoImagen').onchange=function(){
    var f=this.files[0];this.value='';if(!f)return;
    $('dlgFoto').close();leerFoto(f,comprobarBoleta);
  };
  function leerFoto(f,alLeer){
    var l=leyendo($('foto'),'Preparando…');
    Foto.leer(f,function(p){l.decir(p==null?'Preparando…':'Leyendo '+p+'%')})
      .then(function(b){b.original=originalDe(f);return alLeer(b)},function(e){avisar(e.aviso)}).then(l.listo);
  }
  /* ---------- Boleta recibida desde el menú Compartir del celular (la guarda sw.js) ---------- */
  var RECIBIDA='remarcador-recibida',inicioListo=new Promise(function(si){alIniciar=si}),alIniciar;
  function tomarRecibida(){
    if(!window.caches)return Promise.resolve(null);
    return caches.open(RECIBIDA).then(function(c){return c.match('boleta')}).then(function(r){
      return r?r.blob().then(function(b){return new File([b],decodeURIComponent(r.headers.get('x-nombre')||''),{type:r.headers.get('content-type')||''})}):null;
    }).then(function(f){return caches.delete(RECIBIDA).then(function(){return f})}).catch(function(){return null});
  }
  function recibirBoleta(){
    var q=new URLSearchParams(location.search).get('boleta');if(q===null){tomarRecibida();return}
    history.replaceState(null,'',location.pathname);
    tomarRecibida().then(function(f){
      if(!f){inicioListo.then(function(){avisar('No llegó la boleta. Compártela de nuevo o súbela aquí.')});return}
      if(primera){pendiente={seguir:function(){abrirRecibida(f)},cancelar:function(){if(!primera)abrirRecibida(f)}};return}
      abrirRecibida(f);
      if(+q>1)inicioListo.then(function(){avisar('Llegaron '+q+' archivos. Abrí solo el primero.')});
    });
  }
  function abrirRecibida(f){
    ir('mes');
    f.slice(0,1024).text().then(function(t){
      (t.indexOf('%PDF')>=0?leerPdf:leerFoto)(f,function(b){return inicioListo.then(function(){deQueCasa(b)})});
    });
  }
  /* La casa se sabe por el N° de cliente (en una foto puede fallar algún dígito) o, si no viene, por el medidor.
     Si el número no está en ninguna, es una casa nueva, una que aún no lo tiene o un error de lectura. */
  function deQueCasa(b){
    var n=b.medidor&&b.medidor.n,hs=todo.hogares,cerca=b.ocr&&b.cliente?hs.filter(function(x){return x.cliente&&x.cliente.length===b.cliente.length&&!muyDistinto(x.cliente,b.cliente)}):[];
    var h=hs.find(function(x){return b.cliente?igualNum(x.cliente,b.cliente):igualNum(medidorDe(x),n)})||(cerca.length===1?cerca[0]:hs.length===1?hs[0]:null);
    function seguir(x){
      if(x!==datos)usarHogar(x);ir('mes');
      if(x.pausa){soltarBoleta(b);avisar('Estás corrigiendo un mes. Termínalo y comparte la boleta de nuevo.');return}
      comprobarBoleta(b);
    }
    if(h){seguir(h);return}
    var d=$('dlgCliente'),va=null,crear=false,op=b.cliente?hs.filter(function(x){return !x.cliente}):hs;
    $('cliCuerpo').innerHTML=ic('alerta').replace('class="ic"','class="ic alerta"')+'<h2 id="cliTitulo">'+(b.cliente?'Este N° de cliente no está en tus casas':'No pude leer el N° de cliente')+'</h2>'+
      (b.cliente?'<dl class="datos"><div><dt>El de la boleta</dt><dd class="mal">'+esc(b.cliente)+'</dd></div></dl><p>Puede ser una casa nueva o un error de lectura. Compáralo con tu boleta.</p>':'<p>Sin ese número no sé de qué casa es. Elígela, o cancela y carga la boleta de nuevo.</p>')+
      op.map(function(x,i){return '<button class="btn sec" data-casa="'+i+'">Es de '+esc(x.nombre)+(b.cliente?', que aún no tiene número':'')+'</button>'}).join('')+
      '<button class="btn'+(b.cliente?'':' sec')+'" id="cliCrear">'+ic('mas')+'Crear casa nueva</button><button class="btn sec" id="cliNo">Cancelar</button>';
    $('cliCuerpo').querySelectorAll('[data-casa]').forEach(function(x){x.onclick=function(){va=op[+x.dataset.casa];d.close()}});
    $('cliCrear').onclick=function(){crear=true;pendiente={cliente:b.cliente||null,seguir:function(){comprobarBoleta(b)},cancelar:function(){soltarBoleta(b)}};d.close();pedirHogar()};
    $('cliNo').onclick=function(){d.close()};
    d.onclose=function(){if(va)seguir(va);else if(!crear)soltarBoleta(b)};
    d.showModal();
  }
  function soltarBoleta(b){(b.vistas||[]).forEach(function(c){c.width=c.height=0})}
  /* Revisión paso a paso. Lo leído no pasa a la app hasta confirmar todos los datos y que el detalle cuadre. */
  var DESC=' (descuenta)';
  function pasosDe(b){
    var d=b.donde||{};
    /* El número de cliente se muestra siempre, para que se vea que se leyó y de qué casa es. */
    return (simulando?[]:[{t:'N° de cliente',tipo:'cliente',o:b,k:'cliente',en:d.cliente}]).concat([{t:'Período',tipo:'mes',o:b,k:'mes',en:d.mes},{t:'kWh consumidos',tipo:'kwh',o:b,k:'kwh',en:d.kwh}],b.medidor?[{t:'Medidor principal',tipo:'medidor',o:b,k:'medidor',en:d.medidor}]:[],[
      {t:'Electricidad consumida',tipo:'pesos',o:b,k:'elec',en:d.elec},{t:'Total a pagar',tipo:'pesos',o:b,k:'total',en:d.total}],
      Calc.CARGOS.map(function(c){return {t:c.label,resta:c.resta,tipo:'pesos',o:b.cargos,k:c.id,en:d[c.id],cargo:true}}),
        b.otros.map(function(o,i){return {t:o.nombre,tipo:'pesos',o:o,k:'monto',en:d['otro'+i],otro:true}}));
  }
  function revisar(b){
    leida=b;b.vistas=b.vistas||[];b.pasos=pasosDe(b);
    /* Zona del detalle: todo lo encontrado, sin contar el período, que está al otro lado de la hoja. */
    var en=b.pasos.filter(function(p){return p.en&&p.k!=='mes'&&p.k!=='kwh'&&p.k!=='medidor'&&p.k!=='cliente'}),v=en.length?en[en.length-1].en.p:0;
    var cajas=[];en.forEach(function(p){if(p.en.p===v)p.en.l.forEach(function(l){cajas=cajas.concat(l)})});
    b.zona=cajas.length&&b.vistas[v]?{v:v,c:Visor.unir(cajas)}:null;
    pantalla('');$('dlgBoleta').showModal();revInicio();
  }
  function pantalla(html){
    $('dlgBoleta').onscroll=null;$('revCuerpo').innerHTML=html;$('dlgBoleta').scrollTop=0;
    var f=$('revCuerpo').querySelector('[data-foco]');if(f&&$('dlgBoleta').open)f.focus({preventScroll:true});
  }
  function estadoLeida(){
    var r=Calc.calcular({kwh:leida.kwh,elec:leida.elec,total:leida.total,cargos:leida.cargos,otros:leida.otros,medidores:[]});
    r.ok=r.boletaLista;return r;
  }
  function textoEstado(r){
    return r.ok?'El detalle suma '+P(r.detalle)+' y cuadra con la boleta: OK 👍':r.falta.length?'Hay datos que no encontré. Los completas al revisar.'
      :r.detalleDif?'No cuadra: hay '+P(Math.abs(r.detalleDif))+' de diferencia. Compara los montos con tu boleta.':r.errores[0];
  }
  function revInicio(){
    var b=leida,a=datos.actual,r=estadoLeida(),n=b.pasos.filter(function(p){return p.o[p.k]!=null}).length;
    var hay=!vacia(a);
    pantalla('<h2>'+ic('boleta')+'Revisa tu boleta</h2><p class="nota">Leí '+n+' de '+b.pasos.length+' datos. Compáralos con tu boleta.</p>'+
      (b.zona?'<button type="button" class="mini" id="verCompleta"><canvas></canvas><span>Tocar para ver completa</span></button>':'<p class="nota">No pude mostrar la boleta aquí. Tenla a mano para comparar.</p>')+
      (r.ok?'':'<p class="estado mal" id="revEstado">'+esc(textoEstado(r))+'</p>')+
      (hay?'<p class="nota" id="revReemplaza">Reemplazará los datos de boleta que ya escribiste. Las lecturas no cambian.</p>':'')+
      '<button class="btn" id="revisarPasos" data-foco>'+ic('flecha')+'Revisar paso a paso</button>'+
      (todo.revisionOpcional?'<button class="btn sec" id="usarBoleta">Usar sin revisar</button>':'')+'<button class="btn sec" id="cancelarBoleta">Cancelar</button>');
    b.e=-1;
    if(b.zona){Visor.mini($('verCompleta').querySelector('canvas'),b.vistas[b.zona.v],b.zona.c);$('verCompleta').onclick=verCompleta}
    $('revisarPasos').onclick=function(){revPaso(0)};
    if($('usarBoleta'))$('usarBoleta').onclick=usarLeida;
    $('cancelarBoleta').onclick=function(){$('dlgBoleta').close()};
  }
  function valorDe(p){
    if(p.tipo==='mes')return mesTexto(leida.mes||datos.actual.mes)+(leida.periodo?'<small>'+periodoTexto(leida.periodo)+'</small>':'');
    if(p.tipo==='medidor')return p.o.medidor.n?esc(p.o.medidor.n):'Medidor';
    return p.tipo==='kwh'?K(p.o[p.k])+' kWh':P(p.o[p.k]);
  }
  function nombreDe(p){return p.otro?p.o.nombre||'Otro cobro':p.t}
  /* Los datos se confirman en pocos pasos: primero de quién es la boleta, y al final la cuenta completa hasta el total a pagar. */
  function etapas(){
    var g={},l=[];
    leida.pasos.forEach(function(p){
      var c=p.cargo||p.otro||p.k==='total'?'serv':p.k==='elec'?'kwh':p.k;
      (g[c]=g[c]||[]).push(p);
    });
    [['cliente','N° de cliente'],['mes','Período'],['kwh','Electricidad consumida'],['medidor','Medidor principal'],['serv','Cobros y total']].forEach(function(x){if(g[x[0]])l.push({c:x[0],t:x[1],ps:g[x[0]]})});
    return l;
  }
  function cabecera(){
    var l=etapas(),n=l.length,i=leida.e+1;
    return '<div class="prog"><b>Paso '+i+' de '+n+'</b><span>'+l[leida.e].t+'</span></div><div class="barra"><i style="width:'+i/n*100+'%"></i></div>'+(leida.zona?'<div id="visor"></div>':'');
  }
  function mostrarEnBoleta(p){
    var b=leida,z=b.zona;if(!z)return;
    $('visor').appendChild(visor.cv);
    if(!p.en){visor.ir(b.vistas[z.v],z.c);return}
    var u=Visor.unir([].concat.apply([],p.en.l)),w=u.x1-u.x0,an=b.vistas[p.en.p].width*.4;
    if(p.k==='cliente'&&w<an){u={x0:u.x0-(an-w)/2,x1:u.x1+(an-w)/2,y0:u.y0,y1:u.y1};w=an}
    if(p.en.p===z.v&&u.x0>=z.c.x0-2&&u.x1<=z.c.x1+2)u=z.c;else u={x0:u.x0-w*.08,x1:u.x1+w*.08,y0:u.y0,y1:u.y1};
    visor.ir(b.vistas[p.en.p],u,p.en.l);
  }
  function revPaso(e){
    var b=leida,l=etapas();
    if(e<0){revInicio();return}
    if(e>=l.length){revFin();return}
    b.e=e;
    var et=l[e],p=et.ps[0],falta=et.ps.find(function(x){return x.tipo!=='mes'&&x.tipo!=='cliente'&&x.o[x.k]==null&&!sinVer(x)}),cuerpo;
    if(et.c==='serv')cuerpo=cuerpoServicios(et);
    else if(et.c==='cliente')cuerpo=cuerpoCliente();
    else{
      var v=p.o[p.k];
      cuerpo='<p class="preg" id="revPregunta">'+(p.tipo==='mes'?(b.mes?'¿El período es este?':'No encontré el período. ¿La boleta es de este mes?')
          :falta?'No encontré '+(et.c==='kwh'&&v!=null?'el costo':'este dato')+'. Búscalo en tu boleta y escríbelo.':et.c==='kwh'||et.c==='medidor'?'¿Estos datos están bien?':'¿Este dato está bien?')+'</p>'+
        (v==null&&p.tipo!=='mes'?'':'<p class="valor">'+(et.c==='kwh'?'<small>Consumidos</small>':et.c==='medidor'&&v.n?'<small>Número del medidor</small>':'')+valorDe(p)+'</p>')+
        (et.c==='kwh'&&v>0&&b.elec!=null?'<div id="revCosto">'+dl([['Costo de esos '+K(v)+' kWh',P(b.elec)],['Costo de cada kWh',P(b.elec/v,2),1]])+'</div>':'')+
        (p.tipo==='medidor'?'<div id="revLecturas">'+dl((v.de?[['Propiedad',v.de.charAt(0).toUpperCase()+v.de.slice(1)]]:[]).concat([['Lectura actual',K(v.actual)+' kWh'],['Lectura anterior',K(v.anterior)+' kWh']]))+'</div><p class="estado '+(medidorAviso(v,b.kwh)?'mal':'ok')+'" id="revMedidor">'+esc(medidorAviso(v,b.kwh)||K(v.actual)+' − '+K(v.anterior)+(v.cte>1?' × '+v.cte:'')+' = '+K(medidorKwh(v))+' kWh, igual que la boleta')+'</p>':'')+
        (p.tipo==='mes'&&datos.pausa?'<p class="nota">Estás corrigiendo '+mesTexto(datos.actual.mes).toLowerCase()+': el mes no cambia.</p>':'');
    }
    pantalla(cabecera()+cuerpo+
      (falta?'<button class="btn" id="revCorregir" data-foco>'+ic('corregir')+'Escribir el dato</button><button class="btn sec" id="revAtras">'+ic('deshacer')+'Anterior</button>'
        :(et.c==='serv'?'<div class="fijo">':'')+'<button class="btn" id="revSi" data-foco>'+ic(et.c==='cliente'&&!b.cliente?'flecha':'listo')+(et.c==='cliente'&&!b.cliente?datos.cliente?'Seguir':'Seguir sin el número':'Sí, está bien')+'</button>'+(et.c==='serv'?'<button class="btn sec" id="revAtras">'+ic('deshacer')+'Anterior</button></div>'
          :'<div class="par pie"><button class="btn sec" id="revAtras">'+ic('deshacer')+'Anterior</button><button class="btn sec" id="revCorregir">'+ic('corregir')+(et.c==='cliente'&&!b.cliente?'Escribirlo':'Corregir')+'</button></div>')));
    if(et.c==='serv')seguirCuenta(et);
    else mostrarEnBoleta(et.c==='kwh'&&!p.en?et.ps[1]:p);
    if($('revSi'))$('revSi').onclick=function(){
      var x=et.c==='cliente'&&b.cliente&&deOtraCasa({cliente:b.cliente});
      if(x){avisarOtraCasa(x,!b.ocr,function(){p.ok=true;seguir()},function(){});return}
      et.ps.forEach(function(x){if(sinVer(x))x.o[x.k]=0;x.ok=true});
      if(p.tipo==='mes'&&!b.mes)b.mes=datos.actual.mes;
      seguir();
    };
    $('revAtras').onclick=function(){revPaso(e-1)};
    if($('revCorregir'))$('revCorregir').onclick=function(){revCorregir(b.pasos.indexOf(falta||p))};
    conectarValores();
  }
  function cuerpoCliente(){
    var c=leida.cliente,n=esc(datos.nombre);
    return '<p class="preg" id="revPregunta">'+(c?'¿Este dato está bien?':datos.cliente?'No encontré el número de cliente en esta boleta. El de '+n+' es '+esc(datos.cliente)+'.':'No encontré el número de cliente. Puedes escribirlo o seguir sin él.')+'</p>'+
      (c?'<p class="valor"><small>Número de cliente</small>'+esc(c)+'</p>'+(simulando?'':igualNum(c,datos.cliente)?'<p class="estado ok" id="revCliente">✓ Es el de '+n+'</p>'
        :datos.cliente?'<p class="estado mal" id="revCliente">El de '+n+' es '+esc(datos.cliente)+'</p>':'<p class="nota" id="revCliente">Quedará guardado en '+n+', para avisarte si cargas la boleta de otra casa.</p>'):'');
  }
  /* Un cargo que no se vio en la boleta: vale 0 si nadie dice otra cosa. */
  function sinVer(p){return !!p.cargo&&!p.en&&!p.o[p.k]}
  function filaValor(p,t,v){return '<button type="button" data-p="'+leida.pasos.indexOf(p)+'"><span>'+esc(t)+'</span><b>'+v+'</b></button>'}
  function conectarValores(){$('revCuerpo').querySelectorAll('[data-p]').forEach(function(x){x.onclick=function(){revCorregir(+x.dataset.p)}})}
  /* La boleta queda fija arriba y el marco rojo sigue al apartado que se está mirando; si la cuenta cabe entera, se marcan todos. */
  function seguirCuenta(et){
    var b=leida,z=b.zona,d=$('dlgBoleta');
    if(z)$('visor').appendChild(visor.cv);
    ajustarCuenta();
    var mas=$('revCuerpo').querySelector('details');if(mas)mas.ontoggle=reajustar;
    if(!z){d.ajusta=ajustarCuenta;return}
    var ts=[].slice.call($('revCuerpo').querySelectorAll('.sub')),va=null;
    function cajas(t){
      var l=[];
      (t==='res'?b.pasos.filter(function(p){return p.k==='elec'||p.k==='total'}):et.ps.filter(function(p){return p.k!=='total'&&!sinVer(p)&&!!(p.otro?p.o.resta:p.resta)===(t==='des')}))
        .forEach(function(p){if(p.en&&p.en.p===z.v)l=l.concat(p.en.l)});
      return l;
    }
    function ver(){
      var max=d.scrollHeight-d.clientHeight,todo=max<200,i=0;
      if(!todo){
        var a=$('visor').getBoundingClientRect().bottom,y=a+Math.min(1,d.scrollTop/max)*($('revCuerpo').querySelector('.fijo,.btn').getBoundingClientRect().top-a);
        ts.forEach(function(t,k){if(t.getBoundingClientRect().top<=y)i=k});
      }
      var n=todo?'todo':i;if(n===va)return;va=n;
      ts.forEach(function(t,k){t.classList.toggle('viendo',todo||k===i)});
      var l=todo?ts.reduce(function(s,t){return s.concat(cajas(t.dataset.s))},[]):cajas(ts[i].dataset.s);
      if($('visor').hidden)return;
      /* Con la boleta en chico no se leería entera: se acerca al detalle de los cobros. */
      var chica=todo&&$('visor').offsetHeight<200;if(chica)l=l.filter(function(x){return b.pasos.every(function(p){return p.k!=='total'||!p.en||p.en.l.indexOf(x)<0})});
      visor.ir(b.vistas[z.v],z.c,l.length?l:null,todo&&!chica?'todo':'marcos');
    }
    d.onscroll=ver;ver();
    d.ajusta=function(){ajustarCuenta();va=null;ver()};
  }
  function reajustar(){if($('dlgBoleta').open&&$('revCuerpo').querySelector('.cuenta'))$('dlgBoleta').ajusta()}
  addEventListener('resize',reajustar);
  /* La cuenta entera, de una sola mirada: se achican los renglones y la boleta hasta que nada quede fuera. Si ni así cabe, el total queda fijo a la vista. */
  function ajustarCuenta(){
    var d=$('dlgBoleta'),c=$('revCuerpo'),v=leida.zona&&$('visor'),lado=v&&matchMedia('(min-width:900px) and (min-height:520px) and (orientation:landscape)').matches;
    function alto(h){if(v){v.hidden=!h;c.style.setProperty('--visor',h+'px')}}
    function cabe(){return d.scrollHeight<=d.clientHeight}
    c.classList.toggle('lado',!!lado);
    c.style.setProperty('--pie',c.querySelector('.fijo').offsetHeight-16+'px');
    var min=!v?[0]:lado?[60]:[360,220,170,125,105,0],ok=min.some(function(h){
      alto(h);
      return (h>300?[[16,2],[16,1.8]]:h>130?[[16,2.3],[16,2],[16,1.8],[15,1.7]]:[[16,2.3],[16,1.9],[15,1.75],[15,1.6],[14,1.55],[14,1.4]].concat(h?[]:[[13,1.35]])).some(function(m){
        c.style.setProperty('--letra',m[0]+'px');c.style.setProperty('--renglon',m[1]);return cabe()});
    });
    if(!ok||!v||v.hidden)return;
    /* Lo que sobra es para la boleta. */
    if(lado){alto(c.querySelector('.fijo').offsetTop-c.querySelector('.preg').offsetTop-14);return}
    var h=v.offsetHeight-2,libre=Math.floor(innerHeight*.94)-d.offsetHeight;
    alto(Math.min(h+Math.max(0,libre),Math.max(h,innerHeight*.36)));if(!cabe())alto(h);
  }
  /* La cuenta en orden: cobros, descuentos, servicios comunes, electricidad y total. */
  function cuerpoServicios(et){
    var b=leida,tot=et.ps.find(function(p){return p.k==='total'}),ps=et.ps.filter(function(p){return p!==tot}),no=ps.filter(sinVer),si=ps.filter(function(p){return !sinVer(p)});
    function menos(p){return !!(p.otro?p.o.resta:p.resta)}
    function fila(p){var v=p.o[p.k];return filaValor(p,nombreDe(p),v==null?sinVer(p)?'$0':'Falta':(menos(p)&&v?'−':'')+P(v))}
    function suma(l){return l.reduce(function(t,p){return t+(p.o[p.k]||0)},0)}
    function linea(t,v,c){return '<div class="linea'+(c||'')+'"><span>'+t+'</span><b>'+v+'</b></div>'}
    var mas=si.filter(function(p){return !menos(p)}),des=si.filter(menos),com=suma(mas)-suma(des),tiene=ps.every(function(p){return p.o[p.k]!=null||sinVer(p)})&&b.elec!=null&&b.total!=null,dif=tiene?Math.round(com+b.elec-b.total):0;
    return '<p class="preg" id="revPregunta">¿Está bien? Toca un cobro para corregirlo.</p><div class="valores cuenta"><div>'+
      '<p class="sub" data-s="cob">Cobros</p>'+mas.map(fila).join('')+linea('Subtotal',P(suma(mas)),' sub2')+
      (des.length?'<p class="sub" data-s="des">Descuentos</p>'+des.map(fila).join('')+linea('Total descuentos',(suma(des)?'−':'')+P(suma(des)),' sub2'):'')+
      '</div><div><p class="sub" data-s="res">Resultado</p>'+(des.length?linea('Subtotal de cobros',P(suma(mas)))+linea('Total descuentos',(suma(des)?'− ':'')+P(suma(des))):'')+linea('Servicios comunes',(des.length?'= ':'')+P(com),des.length?' igual':'')+(b.elec!=null?linea('Electricidad consumida',(b.elec<0?'':'+ ')+P(b.elec)):'')+'</div>'+
      filaValor(tot,'Total a pagar',b.total==null?'Falta':(dif?'':'= ')+P(b.total)).replace('<button','<button class="total"')+'</div>'+
      (tiene?'<p class="estado '+(dif?'mal':'ok')+'" id="revCuenta">'+(dif?'La cuenta da '+P(com+b.elec)+' y la boleta dice '+P(b.total):'Igual que la boleta')+'</p>':'')+
      (no.length?'<details><summary>No aparecen en la boleta ('+no.length+')</summary><div class="valores">'+no.map(fila).join('')+'</div></details>':'');
  }
  /* Al corregir desde el final, vuelve al final si todo lo demás ya está confirmado. */
  function seguir(){
    if(leida.volver&&leida.pasos.every(function(p){return p.ok}))revFin();else revPaso(leida.e+1);
  }
  function revCorregir(i,nuevo){
    var b=leida,p=b.pasos[i],o=p.o,r=!!o.resta,par=p.k==='kwh'||p.k==='elec',ls=etapas(),fin=b.e>=ls.length;
    b.e=ls.findIndex(function(x){return x.ps.indexOf(p)>=0});
    /* Lo que se ve en grupo vuelve a su grupo; desde el final, vuelve al final. */
    var listo=function(){if(b.volver)seguir();else if(par||p.cargo||p.otro||p.k==='total')revPaso(b.e);else seguir()};
    var campo=function(id,t,attr){return '<label class="campo"><span>'+t+'</span><input id="'+id+'" autocomplete="off" '+attr+'></label>'};
    pantalla(cabecera()+(p.tipo==='mes'?(datos.pausa?'':campo('cMes','Mes de la boleta','type="month"'))+'<div class="par">'+campo('cDesde','Desde','type="date"')+campo('cHasta','Hasta','type="date"')+'</div>'
        :p.tipo==='cliente'?campo('cCliente','N° de cliente','inputmode="numeric" maxlength="15"')
        :p.tipo==='medidor'?campo('cNumero','Número del medidor','inputmode="numeric" maxlength="15"')+'<div class="par">'+campo('cAnt','Lectura anterior','inputmode="decimal"')+campo('cAct','Lectura actual','inputmode="decimal"')+'</div>'
        :par?campo('cKwh','kWh consumidos','inputmode="decimal" placeholder="0"')+campo('cElec','Electricidad consumida ($)','inputmode="numeric" placeholder="0"')
        :(p.otro?campo('cNombre','¿Qué es?','maxlength="60" placeholder="Ej.: Subsidio eléctrico"'):'')+
         campo('cValor',esc(p.otro?'Monto ($)':p.t+' ($)'),'inputmode="numeric" placeholder="0"')+
         (p.otro?'<div class="seg"><button type="button" data-r="">Suma</button><button type="button" data-r="1">Descuenta</button></div>':''))+
      '<p class="estado mal" id="cError" role="alert"></p><button class="btn" id="cGuardar">'+ic('listo')+'Guardar y seguir</button><button class="btn sec" id="cVolver">'+(nuevo?'Cancelar':'Volver sin cambiar')+'</button>'+
      (p.otro&&!nuevo?'<button class="btn borrar" id="cQuitar">'+ic('quitar')+'No está en la boleta: quitar</button>':''));
    mostrarEnBoleta(p);
    var quitar=function(){b.otros.splice(b.otros.indexOf(o),1);b.pasos.splice(i,1)};
    if(p.tipo==='mes'){
      if($('cMes'))$('cMes').value=b.mes||datos.actual.mes;
      if(b.periodo){$('cDesde').value=b.periodo.desde;$('cHasta').value=b.periodo.hasta}
      $('cHasta').onchange=function(){if(this.value&&$('cMes'))$('cMes').value=this.value.slice(0,7)};
    }else if(p.tipo==='cliente'){
      $('cCliente').value=b.cliente||'';$('cCliente').focus({preventScroll:true});
    }else if(p.tipo==='medidor'){
      $('cNumero').value=b.medidor.n||'';$('cAnt').value=K(b.medidor.anterior);$('cAct').value=K(b.medidor.actual);
    }else if(par){
      $('cKwh').value=b.kwh==null?'':K(b.kwh);$('cElec').value=b.elec==null?'':P(b.elec);
      ['cKwh','cElec'].forEach(function(x){$(x).onfocus=function(){this.select()};$(x).onkeydown=function(e){if(e.key==='Enter')$('cGuardar').click()}});
      $(p.k==='kwh'?'cKwh':'cElec').focus({preventScroll:true});
    }else{
      $('cValor').value=o[p.k]==null?'':P(o[p.k]);
      $('cValor').onfocus=function(){this.select()};
      $('cValor').onkeydown=function(e){if(e.key==='Enter')$('cGuardar').click()};
      if(p.otro){
        $('cNombre').value=o.nombre;
        var bs=$('revCuerpo').querySelectorAll('.seg button'),marcar=function(){bs.forEach(function(x){x.setAttribute('aria-pressed',!!x.dataset.r===r)})};
        bs.forEach(function(x){x.onclick=function(){r=!!x.dataset.r;marcar()}});marcar();
      }
      $(p.otro&&nuevo?'cNombre':'cValor').focus({preventScroll:true});
    }
    $('cGuardar').onclick=function(){
      var mal=function(t){$('cError').textContent=t};
      if(p.tipo==='mes'){
        var m=$('cMes')?$('cMes').value:b.mes||datos.actual.mes,de=$('cDesde').value,a=$('cHasta').value;
        if(!/^\d{4}-\d{2}$/.test(m))return mal('Elige el mes de la boleta.');
        if((de||a)&&!(de&&a&&de<a))return mal('Revisa las fechas: falta una o están al revés.');
        if(a&&$('cMes')&&a.slice(0,7)!==m)return mal('El mes debe ser el de la fecha "Hasta".');
        b.mes=m;b.periodo=de?{desde:de,hasta:a}:null;
      }else if(p.tipo==='cliente'){
        b.cliente=digitos($('cCliente').value)||null;b.ocr=false;p.ok=false;revPaso(b.e);return;
      }else if(p.tipo==='medidor'){
        var an=Calc.leerKwh($('cAnt').value),ac=Calc.leerKwh($('cAct').value);
        if(an==null||ac==null)return mal('Escribe las dos lecturas del medidor.');
        if(ac<an)return mal('La lectura actual no puede ser menor que la anterior.');
        b.medidor={n:$('cNumero').value.trim()||null,anterior:an,actual:ac,cte:b.medidor.cte,de:b.medidor.de};
        p.ok=true;revPaso(b.e);return;
      }else if(par){
        var kw=Calc.leerKwh($('cKwh').value),el=Calc.leerPesos($('cElec').value);
        if(kw==null||el==null)return mal('Escribe los kWh y su costo.');
        if(kw<=0)return mal('Los kWh deben ser mayores que 0.');
        b.kwh=kw;b.elec=el;
      }else{
        var v=Calc.leerPesos($('cValor').value);
        if(v==null)return mal('Escribe el dato. Si no viene en la boleta, pon 0.');
        if(p.otro){
          if(!$('cNombre').value.trim())return mal('Escribe qué es este cobro.');
          o.nombre=$('cNombre').value.trim();o.resta=r;
        }
        o[p.k]=v;
      }
      p.ok=true;listo();
    };
    $('cVolver').onclick=function(){if(nuevo)quitar();if(fin||nuevo)revFin();else revPaso(b.e)};
    if($('cQuitar'))$('cQuitar').onclick=function(){quitar();listo()};
  }
  function revFin(){
    var b=leida,r=estadoLeida(),n=b.pasos.length;
    b.e=etapas().length;b.volver=true;
    if(r.ok&&b.pasos.every(function(p){return p.ok})){
      n=b.pasos.filter(function(p){return p.o[p.k]!=null}).length;
      pantalla('<div class="centro"><div class="tic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div><h2>Boleta revisada</h2><p class="nota">Confirmaste los '+n+' datos.</p></div>'+
        dl([[b.periodo?'Período':'Mes',b.periodo?periodoTexto(b.periodo):mesTexto(b.mes||datos.actual.mes)],['Consumo',K(b.kwh)+' kWh'],['Electricidad',P(b.elec)],['Costo de cada kWh',P(b.elec/b.kwh,2)],['Servicios comunes',P(r.comunes)],['Total a pagar',P(b.total),1]])+
        '<p class="estado ok centro" id="revEstado">Todo cuadra: OK 👍</p><button class="btn" id="terminar" data-foco>'+ic('medidor')+'Seguir con las lecturas</button><button class="btn sec" id="revAtras">'+ic('deshacer')+'Volver a revisar</button>');
      $('terminar').onclick=usarLeida;$('revAtras').onclick=function(){revPaso(b.e-1)};
      return;
    }
    pantalla('<h2>Todavía no cuadra</h2><p class="estado mal" id="revEstado">'+esc(r.falta.length?'Faltan datos por completar.':textoEstado(r))+'</p>'+
      '<p class="nota">El detalle suma '+P(r.detalle)+(r.comunes==null?'':' y debería sumar '+P(r.comunes)+' (total menos electricidad)')+'. Toca el dato que quieras corregir.</p>'+
      '<div class="valores">'+b.pasos.map(function(p,i){return p.tipo==='mes'||p.tipo==='medidor'||p.tipo==='cliente'?'':'<button type="button" data-p="'+i+'"><span>'+esc(nombreDe(p)+((p.otro?p.o.resta:p.resta)?DESC:''))+'</span><b>'+(p.o[p.k]==null?'Falta':valorDe(p))+'</b></button>'}).join('')+'</div>'+
      '<button class="btn" id="faltaCobro">'+ic('mas')+'Agregar un cobro que falta</button><button class="btn sec" id="cancelarBoleta">Cancelar</button>');
    conectarValores();
    $('faltaCobro').onclick=function(){
      var o={nombre:'',monto:null,resta:false};
      b.otros.push(o);b.pasos.push({t:'',tipo:'pesos',o:o,k:'monto',otro:true});revCorregir(b.pasos.length-1,true);
    };
    $('cancelarBoleta').onclick=function(){$('dlgBoleta').close()};
  }
  function guardarBoleta(o){
    if(simulando||!o)return;
    var clave=claveBoleta();
    o.then(function(x){return Boletas.poner(clave,x)}).then(pintarBoletaGuardada,function(){avisar('La boleta se leyó, pero no se pudo guardar para adjuntarla.')});
  }
  function originalDe(f,tipo){var p=f.arrayBuffer().then(function(d){return {tipo:tipo||f.type||'image/jpeg',datos:d}});p.catch(function(){});return p}
  function usarLeida(){
    var a=datos.actual;
    if(leida.mes&&!datos.pausa)a.mes=leida.mes;
    ['kwh','elec','total','cargos','otros','periodo','medidor'].forEach(function(k){a[k]=leida[k]});a.confirmada=true;
    if(leida.cliente&&!(leida.ocr&&leida.pasos.some(function(p){return p.tipo==='cliente'&&!p.ok}))){a.cliente=leida.cliente;if(!simulando){if(!datos.cliente)datos.cliente=leida.cliente;if(igualNum(datos.cliente,leida.cliente))delete datos.clienteNuevo}}
    if(leida.titular){a.titular=leida.titular;if(!simulando)datos.titular=leida.titular}else delete a.titular;
    guardar();guardarBoleta(leida.original);pintarMes();$('dlgBoleta').close();avisar('Boleta lista. Ahora ingresa las lecturas.');
    $('boletaMes').scrollIntoView({block:'start'});scrollBy(0,-60);
  }
  /* El botón Atrás del celular retrocede un paso en vez de perder la revisión. */
  $('dlgBoleta').addEventListener('cancel',function(e){if(!leida||!(leida.e>=0))return;e.preventDefault();if($('cVolver'))$('cVolver').click();else revPaso(Math.min(leida.e,etapas().length)-1)});
  /* La boleta se descarta al cerrar: no queda guardada. */
  $('dlgBoleta').addEventListener('close',function(){
    if(leida)leida.vistas.forEach(function(c){c.width=c.height=0});
    leida=null;visor.soltar();$('revCuerpo').innerHTML='';$('hojas').innerHTML='';
  });
  var acerca=1;
  function verCompleta(){
    var h=$('hojas');h.innerHTML='';leida.vistas.forEach(function(c){h.appendChild(c)});
    acerca=1;$('dlgCompleta').showModal();acercar(1);h.scrollTop=h.scrollLeft=0;
  }
  /* Acerca sin perder el punto (px,py) que se está mirando. */
  function acercar(z,px,py){
    var h=$('hojas');z=Math.max(1,Math.min(6,z));
    if(px==null){px=h.clientWidth/2;py=h.clientHeight/2}
    var f=z/acerca,x=(h.scrollLeft+px)*f-px,y=(h.scrollTop+py)*f-py;
    acerca=z;h.querySelectorAll('canvas').forEach(function(c){c.style.width=z*100+'%'});
    h.scrollLeft=x;h.scrollTop=y;
  }
  $('verMas').onclick=function(){acercar(acerca*1.6)};
  $('verMenos').onclick=function(){acercar(acerca/1.6)};
  $('cerrarCompleta').onclick=function(){$('dlgCompleta').close()};
  (function(){
    var h=$('hojas'),d0=0,z0=1,m=function(t){return Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY)};
    h.addEventListener('touchstart',function(e){if(e.touches.length===2){d0=m(e.touches);z0=acerca}},{passive:true});
    h.addEventListener('touchmove',function(e){
      if(e.touches.length!==2||!d0)return;
      e.preventDefault();var t=e.touches,r=h.getBoundingClientRect();
      acercar(z0*m(t)/d0,(t[0].clientX+t[1].clientX)/2-r.left,(t[0].clientY+t[1].clientY)/2-r.top);
    },{passive:false});
    h.addEventListener('touchend',function(e){if(e.touches.length<2)d0=0});
  })();

  $('verResultado').onclick=function(){ir('resultado')};

  /* ---------- Resultado ---------- */
  /* La casa principal va primero; i sigue siendo su lugar en r.medidores. */
  function enOrden(r){return r.medidores.map(function(o,i){return {o:o,i:i}}).sort(function(x,y){return !!(y.o.principal||y.o.casa)-!!(x.o.principal||x.o.casa)||x.i-y.i})}
  function resultadoHtml(d,r,cierre){
    var e=Imagen.estado(r);
    return '<div class="tarjeta resumen"><div data-dibujo>'+planoDe(d,r)+'</div><div><p class="cadaKwh"><span>'+ic('rayo')+'Costo de cada kWh</span><b>'+P(r.costoKwh,2)+'</b></p>'+dl((periodoDe(d)?[['Período',periodoDe(d)]]:[]).concat([['Total de la boleta',P(d.total)],['Servicios comunes',P(r.comunes)],
        ['Consumo de la boleta',K(d.kwh)+' kWh'],['Consumo de los remarcadores',K(r.kwhRemarcadores)+' kWh'],[d.principal?'Total repartido':'Total remarcadores',P(r.totalRemarcadores),1]]))+
      '<p class="estado '+(e.ok?'ok':'mal')+'">'+esc(e.texto)+'</p>'+(r.repartido?'<p class="estado">'+esc(K(Math.abs(r.sinRegistrar))+' kWh '+(r.sinRegistrar<0?'sobrantes ':'')+(!r.repartidoA?'repartidos en partes iguales':r.repartidoA.length===1?'asignados a '+r.repartidoA[0]:'repartidos en partes iguales entre '+r.repartidoA.slice(0,-1).join(', ')+' y '+r.repartidoA[r.repartidoA.length-1]))+'</p>':'')+
      '<div data-reparto></div><div data-cierre></div><button class="btn'+(cierre?' sec':'')+'" data-compartir>'+ic('compartir')+'Compartir</button></div></div><div class="porCasa">'+
      enOrden(r).map(function(q){
        var o=q.o;
        return '<div class="tarjeta"><h3>'+ic(o.principal||o.casa?'casa':'medidor')+esc(o.nombre)+(o.casa&&o.nombre!=='Casa principal'?' (casa principal)':'')+'</h3>'+dl((o.principal?[]:[['Lecturas',K(o.anterior)+' → '+K(o.actual)]]).concat([[o.principal?'Consumo (resto de la boleta)':'Consumo',K(o.consumo)+' kWh']],
          Imagen.filaExtra(o),
          [['Pago por consumo',P(o.pagoKwh)],['Servicios comunes',P(o.comunes)],['Total del mes',P(o.total),1,Imagen.marca(r,o)]]))+'</div>'}).join('')+'</div>';
  }
  /* ---------- Compartir: primero cómo, después qué ---------- */
  function nodosDe(r){return r.medidores.map(function(o){return {top:Imagen.marca(r,o),n:o.nombre,p:o.principal||o.casa,i2:o.casa,a:K(o.consumo+(o.extra||0))+' kWh',b:P(o.total)}})}
  /* De la boleta del mes; si ese mes no lo trae (foto o a mano), lo último que se leyó de esta casa. */
  function titularDe(d){
    if(simulando&&!d.titular)return d.cliente?['Cliente N° '+d.cliente]:[];
    var t=d.titular||(!d.cliente||igualNum(d.cliente,datos.cliente)?datos.titular:null)||{},c=d.cliente||datos.cliente;
    return [t.nombre,t.direccion,t.comuna,c&&'Cliente N° '+c].filter(Boolean);
  }
  function planoDe(d,r){return Instalacion.dibujar([K(d.kwh)+' kWh',P(d.total)],nodosDe(r))}
  function conectarCompartir(caja,d,r){caja.querySelector('[data-compartir]').onclick=function(){abrirCompartir(d,r)}}
  function abrirCompartir(d,r){
    var fmt='png',boleta=null,turno=0,b=$('compartir'),texto='';
    $('compOpciones').innerHTML=[{v:'todos',n:'Total',s:'Plano, boleta, división y datos del cliente',m:d.total}].concat(enOrden(r).map(function(q){return {v:q.i,n:q.o.nombre,s:'Solo su detalle',m:q.o.total,top:Imagen.marca(r,q.o)}})).map(function(o,i){
      return '<label class="op"><input type="radio" name="que" value="'+o.v+'"'+(i?'':' checked')+'><span><strong>'+esc(o.n)+'</strong><small>'+o.s+'</small></span><b'+claseMarca(o.top)+'>'+P(o.m)+'</b></label>'}).join('');
    function preparar(){
      var t=++turno,k=document.querySelector('[name=que]:checked').value,uno=k==='todos'?null:r.medidores[+k],mes=mesDe(d);
      texto=fmt==='pdf'?'Compartir PDF':'Compartir imagen';
      archivo=null;b.disabled=true;b.textContent='Preparando…';
      Imagen.preparar(planoDe(d,r)).then(function(plano){
        var c=uno?Imagen.individual(d,r,uno,APP_NAME,mes,periodoDe(d)):Imagen.general(d,r,APP_NAME,mes,periodoDe(d),plano,titularDe(d));
        return fmt==='pdf'?Compartir.pdf(c,$('adjuntar').checked?boleta:null,(uno?uno.nombre:'Cuenta de luz')+' · '+mes):new Promise(function(si){c.toBlob(si,'image/png')});
      }).then(function(datos){
        if(t!==turno)return;
        var n=(uno?uno.nombre:'resumen').normalize('NFD').replace(/[^\w]+/g,'-').toLowerCase();
        archivo=new File([datos],'luz-'+d.mes+'-'+n+'.'+fmt,{type:fmt==='pdf'?'application/pdf':'image/png'});
        b.disabled=false;b.innerHTML=ic('compartir')+texto;
      }).catch(function(){if(t===turno){b.textContent='No se pudo preparar';avisar('No se pudo preparar el archivo. Prueba con otra opción.')}});
    }
    function formato(f){
      fmt=f;document.querySelectorAll('[data-fmt]').forEach(function(x){x.setAttribute('aria-pressed',x.dataset.fmt===f)});
      $('compAdjunta').hidden=f!=='pdf';preparar();
    }
    function nota(){
      $('adjuntar').disabled=!boleta;$('compAdjunta').classList.toggle('apagada',!boleta);
      $('adjNota').textContent=!boleta?(d===datos.actual?'Primero sube la boleta en PDF o foto.':'La boleta de este mes ya se borró.'):$('adjuntar').checked?'Se verán el nombre, la dirección y el número de cliente.':'La boleta original completa.';
    }
    document.querySelectorAll('[data-fmt]').forEach(function(x){x.onclick=function(){formato(x.dataset.fmt)}});
    document.querySelectorAll('[name=que]').forEach(function(x){x.onchange=preparar});
    $('adjuntar').checked=false;$('adjuntar').onchange=function(){nota();preparar()};nota();
    if(d===datos.actual&&!simulando)Boletas.traer(claveBoleta()).then(function(x){boleta=x||null;nota()});
    formato('png');$('dlgCompartir').showModal();
  }
  $('cerrarCompartir').onclick=function(){$('dlgCompartir').close()};
  $('compartir').onclick=function(){
    if(!archivo)return;
    if(navigator.canShare&&navigator.canShare({files:[archivo]})){
      navigator.share({files:[archivo]}).then(function(){$('dlgCompartir').close()},function(e){if(e.name!=='AbortError')descargar()});
    }else descargar();
  };
  function bajar(f){
    var l=document.createElement('a'),u=URL.createObjectURL(f);l.href=u;l.download=f.name;l.click();
    setTimeout(function(){URL.revokeObjectURL(u)},60000);
  }
  function descargar(){
    bajar(archivo);
    $('dlgCompartir').close();avisar('Archivo descargado. Adjúntalo en WhatsApp.');
  }

  /* ---------- Boleta temporal: una por casa, más otra si se está corrigiendo un mes ---------- */
  function claveBoleta(){return datos.id+(datos.pausa?'|corregir':'|mes')}
  function pintarBoletaGuardada(){
    var d=datos;$('boletaGuardada').hidden=true;
    if(!simulando)Boletas.traer(claveBoleta()).then(function(x){if(d===datos&&!simulando)$('boletaGuardada').hidden=!x});
  }
  if(!primera)Boletas.limpiar([].concat.apply([],todo.hogares.map(function(h){return [h.id+'|mes',h.id+'|corregir'].concat(clavesFoto(h.id+'|mes',h.actual,h.pausa),clavesFoto(h.id+'|corregir',h.actual))})));
  function clavesFoto(base,a,b){return a.medidores.concat(b?b.medidores:[]).map(function(m){return base+'|'+m.id})}
  function clavesMes(){var c=claveBoleta();return [c].concat(clavesFoto(c,datos.actual))}
  function olvidarBoletas(claves){soltarFotos(claves);return Boletas.borrar(claves).then(pintarBoletaGuardada)}
  $('borrarBoleta').onclick=function(){
    confirmar('¿Borrar la boleta guardada? Los datos que ya leíste no cambian, pero no podrás adjuntarla al compartir.','Borrar boleta',function(){olvidarBoletas([claveBoleta()]);avisar('Boleta borrada')})};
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
    conectarCompartir(v,a,r);botonReparto(v.querySelector('[data-reparto]'),a,r);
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
    olvidarBoletas([claveBoleta()]);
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
      olvidarBoletas([datos.id+'|corregir'].concat(clavesFoto(datos.id+'|corregir',c)));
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
    var pos=ms.findIndex(function(m){return m.id===datos.actual.casaRem});
    if(pos>=0)h.actual.casaRem=h.actual.medidores[pos].id;
    if(datos.actual.sinPrincipal)h.actual.sinPrincipal=true;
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
    /* Si la cuenta cuadra no hay nada que asignar: solo queda deshacer lo ya asignado. */
    var debe=r.sinRegistrar;if(!debe)return;
    var sobra=debe<0,dif=Math.abs(debe),sig=sobra?'−':'+';
    function parte(n){return sig+K(dif/n)+' kWh y '+sig+P(dif/n*r.costoKwh)}
    var b=document.createElement('button');b.className='btn sec';b.id='btnReparto';
    b.innerHTML=r.repartido?ic('deshacer')+'Deshacer reparto':ic('repartir')+(sobra?'Asignar kWh sobrantes':'Asignar kWh faltantes');caja.appendChild(b);
    b.onclick=function(){
      if(r.repartido){var antes=a.reparto.antes;if(antes!=null)ponerPrincipal(a,antes);delete a.reparto;guardar();pintarResultado();return}
      var kwh=K(dif),t=sobra||tipoPrincipal(a),caja=$('opcionesReparto');
      var ms=r.medidores.filter(function(o){return !o.principal}).sort(function(x,y){return !!y.casa-!!x.casa});
      /* La casa principal sin remarcador también puede recibir su parte de lo que falta. */
      var pri=!sobra&&t!=='si',us=pri?ms.concat({id:'principal',nombre:'Casa principal'}):ms,sigue=datos.pausa?'':' Queda así para los meses siguientes.';
      $('repTitulo').textContent=sobra?'¿A quién le asigno estos '+kwh+' kWh sobrantes?':'¿De quién son estos '+kwh+' kWh?';
      $('repartir').lastChild.textContent='Asignar';
      $('repNota').textContent=sobra?'Los remarcadores suman '+K(r.kwhRemarcadores)+' kWh y la boleta dice '+K(a.kwh)+'.':'La boleta dice '+K(a.kwh)+' kWh y los remarcadores suman '+K(r.kwhRemarcadores)+'.';
      function op(v,titulo,nota,si){return '<label class="op"><input type="radio" name="rep" value="'+v+'"'+(si?' checked':'')+'><span><strong>'+titulo+'</strong><small>'+nota+'</small></span></label>'}
      caja.innerHTML=(pri?op('conpri','Todos y la casa principal, en partes iguales',parte(us.length)+' a cada uno.'+sigue,true)
          :ms.length>1?op('todos','Todos, en partes iguales',parte(ms.length)+' a cada uno.',true):op('todos','A '+esc(ms[0].nombre),parte(1)+'.',true))+
        (us.length>1?op('elegir','Elegir a quién','Uno o varios ('+parte(1)+').')+
          '<div id="entre" hidden>'+us.map(function(o){return '<label><input type="checkbox" name="quien" value="'+esc(o.id)+'"><strong>'+esc(o.nombre)+'</strong><small></small></label>'}).join('')+'</div>':'');
      var qs=[].slice.call(caja.querySelectorAll('[name=quien]'));
      qs.forEach(function(q){q.onchange=function(){
        var n=qs.filter(function(x){return x.checked}).length;
        qs.forEach(function(x){x.parentNode.querySelector('small').textContent=x.checked?parte(n):''});
        $('repError').textContent='';
      }});
      $('repError').textContent='';
      caja.querySelectorAll('[name=rep]').forEach(function(x){x.onchange=function(){if($('entre'))$('entre').hidden=x.value!=='elegir';$('repError').textContent=''}});
      $('repartir').onclick=function(){
        var m=caja.querySelector('[name=rep]:checked').value;
        var ids=m==='elegir'?qs.filter(function(q){return q.checked}).map(function(q){return q.value}):[],con=m==='conpri'||ids.indexOf('principal')>=0;
        if(con)ponerPrincipal(a,'no');
        if(con&&ids.length===1)delete a.reparto;
        else{
          if(m==='elegir'&&!ids.length){$('repError').textContent='Marca al menos uno.';return}
          var van=m==='todos'?ms:ms.filter(function(o){return ids.indexOf(o.id)>=0}),corto=sobra&&van.find(function(o){return o.consumo<dif/van.length});
          if(corto){$('repError').textContent=corto.nombre+' consumió '+K(corto.consumo)+' kWh: no alcanza para descontarle '+K(dif/van.length)+'.';return}
          a.reparto={a:sobra&&ms.length===1?[ms[0].id]:m!=='elegir'||ids.length===qs.length?'todos':ids,kwh:debe};
          if(con)a.reparto.antes=t; /* para que deshacer deje la casa como estaba */
        }
        guardar();$('dlgReparto').close();pintarResultado();scrollTo(0,0);
        if(con&&!a.reparto)avisar('La casa principal paga la diferencia');
      };
      $('dlgReparto').showModal();
    };
  }
  $('cancelarReparto').onclick=function(){$('dlgReparto').close()};
  function nuevoMes(){
    var antes=datos.historial,a=datos.actual,viejas=clavesMes();
    datos.historial=datos.historial.filter(function(h){return h.mes!==a.mes});
    a.medidores.forEach(function(m){delete m.foto}); /* la foto no se guarda con el mes */
    datos.historial.push(a);
    datos.historial.sort(function(x,y){return x.mes<y.mes?1:-1});
    delete datos.clienteNuevo;
    datos.actual={mes:mesSiguiente(a.mes),kwh:null,elec:null,total:null,cargos:{},otros:[],principal:!!a.principal,casaRem:a.casaRem,sinPrincipal:a.sinPrincipal,medidor:a.medidor&&a.medidor.n?{n:a.medidor.n}:null,
      medidores:a.medidores.map(function(m){return {id:m.id,nombre:m.nombre,anterior:m.actual,actual:null,serie:m.serie}})};
    if(!guardar()){datos.historial=antes;datos.actual=a;ir('resultado');return}
    olvidarBoletas(viejas);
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
      conectarCompartir(v,h,r);
      $('atras').onclick=function(){abierto=null;ir('historial')};
      if($('borrar'))$('borrar').onclick=function(){confirmar('¿Borrar '+mesTexto(h.mes)+' del historial? No se puede recuperar.','Borrar',function(){
        datos.historial.splice(datos.historial.indexOf(h),1);guardar();abierto=null;ir('historial')})};
      return;
    }
    v.innerHTML='<h2>'+ic('historial')+'Historial</h2>'+(datos.historial.length?'<div class="meses">'+datos.historial.map(function(x){
      var rx=Calc.calcular(x,true),top=Imagen.mayor(rx),menos=Imagen.menor(rx);
      return '<button class="tarjeta fila" data-mes="'+x.mes+'"><span><i class="nombreMes">'+mesTexto(x.mes)+'</i>'+(periodoDe(x)?'<small>'+periodoDe(x)+'</small>':'')+'</span><b>'+P(x.total)+'</b>'+(rx.costoKwh!=null?'<span class="gasto">Cada kWh: <strong>'+P(rx.costoKwh,2)+'</strong></span>':'')+(top?'<span class="gasto">Gastó más: <strong>'+esc(top.nombre)+'</strong><i class="capsula">'+P(top.total)+'</i></span>':'')+(menos?'<span class="gasto">Gastó menos: <strong>'+esc(menos.nombre)+'</strong><i class="capsula menos">'+P(menos.total)+'</i></span>':'')+'</button>'}).join('')+'</div>'
      :'<p class="nota">Aquí aparecerán los meses que guardes desde Resultado.</p>');
    v.querySelectorAll('[data-mes]').forEach(function(b){b.onclick=function(){abierto=b.dataset.mes;ir('historial')}});
  }

  /* ---------- Hogares y ajustes ---------- */
  function mesDe(d){return mesTexto(d.mes)+(simulando?' · Simulación':todo.hogares.length>1?' · '+datos.nombre:'')}
  function pintarHogarActual(){$('hogarActual').textContent=datos.nombre}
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
  var conPrincipal='';
  /* Qué pasa con cada respuesta: [título, qué se cobra, ejemplo] */
  var NOTA_PRI={no:['No tiene remarcador','Paga los kWh que no marcan los remarcadores, más su parte de los servicios comunes.','La boleta trae 200 kWh y los remarcadores suman 150: la casa principal paga los 50 que quedan.'],
    si:['Tiene su propio remarcador','Paga lo que marca el suyo, más su parte de los servicios comunes. Cuéntalo entre los de arriba: será el primero de la lista.','Son 2 casas interiores y la principal, todas con remarcador: elige 3.']};
  function marcarPrincipal(si){
    conPrincipal=si;
    document.querySelectorAll('[data-pri]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.pri===si)});
    var n=NOTA_PRI[si],c=$('notaPri');c.className=n?'elegida':'';
    c.innerHTML=n?'<strong>'+n[0]+'</strong><p>'+n[1]+'</p><p class="ej">Ejemplo: '+n[2]+'</p>':'La casa principal es la que tiene el medidor de la compañía. Elige una y te explico qué pasa.';
  }
  document.querySelectorAll('[data-pri]').forEach(function(b){b.onclick=function(){marcarPrincipal(b.dataset.pri)}});
  function pedirHogar(){
    $('hogarTitulo').textContent=primera?'Te damos la bienvenida a '+APP_NAME:pendiente?'Crear casa nueva':'Agregar casa';
    $('hogarNota').textContent=pendiente?(pendiente.cliente?'Para la boleta del cliente '+pendiente.cliente+'. ':'')+'Al terminar, sigues con la misma boleta.':primera?'Cuéntame de tu casa para dejar todo listo. Te lo pregunto una sola vez.':'Tendrá su propia boleta, lecturas e historial.';
    $('hogarNombre').value=primera?'Mi hogar':'';$('hogarNombre').placeholder='Ej.: Casa de la playa';$('hogarMas').value='';
    $('crearHogar').textContent=primera?'Empezar':pendiente?'Crear y seguir con la boleta':'Agregar casa';$('cancelarHogar').hidden=primera;$('traerCopia').hidden=!primera;
    marcarCantidad(2);marcarPrincipal('');$('dlgHogar').showModal();
  }
  $('dlgHogar').addEventListener('cancel',function(e){if(primera)e.preventDefault()});
  $('dlgHogar').addEventListener('close',function(){if(primera)pedirHogar();else if(pendiente){var x=pendiente;pendiente=null;x.cancelar()}});
  $('cancelarHogar').onclick=function(){$('dlgHogar').close()};
  $('crearHogar').onclick=function(){
    var n=cantidad==='mas'?Calc.leerPesos($('hogarMas').value):+cantidad;
    if(!n||n>MAX){$('hogarError').textContent='Escribe cuántos remarcadores son, de 1 a '+MAX+'.';$('hogarMas').focus();return}
    var h=hogar($('hogarNombre').value.trim()||(primera?'Mi hogar':'Casa '+(todo.hogares.length+1)),n,conPrincipal);
    if(primera)todo.hogares=[h];else todo.hogares.push(h);
    var sigue=pendiente;pendiente=null;if(sigue&&sigue.cliente)h.cliente=sigue.cliente;
    primera=false;$('dlgHogar').close();usarHogar(h);ir('mes');if(sigue)sigue.seguir();
  };
  function cantidadTexto(a){var n=a.medidores.length;return (n===1?'1 remarcador':n+' remarcadores')+(a.principal?' y casa principal':'')}
  /* ---------- Pantalla de casas ---------- */
  function vacia(a){return a.kwh==null&&a.elec==null&&a.total==null&&!a.otros.length&&!Object.keys(a.cargos).some(function(k){return a.cargos[k]!=null})}
  function estadoMes(h){
    var a=h.actual,r=Calc.calcular(a),n=r.medidores.filter(function(o){return !o.principal&&(o.consumo==null||o.menor)}).length;
    if(h.pausa)return {t:'Corrigiendo '+mesTexto(a.mes).toLowerCase()};
    return {ok:r.completo,t:mesTexto(a.mes)+': '+(r.completo?'listo para guardar':!r.boletaLista?(vacia(a)?'falta la boleta':'falta completar la boleta'):n?(n===1?'falta 1 lectura':'faltan '+n+' lecturas'):'revisa las lecturas')};
  }
  function avisoMas(){
    var l=$('listaCasas');if(l)$('masCasas').hidden=l.scrollTop>16||l.scrollHeight-l.clientHeight<24;
  }
  addEventListener('resize',avisoMas);
  /* En el inicio, el botón de día y noche va dentro de la etiqueta de la primera casa; en el resto, arriba. */
  var tema=$('tema');
  function guardarTema(){document.querySelector('header').appendChild(tema)}
  function pintarCasas(){
    var v=$('v-casas');
    guardarTema();
    v.innerHTML='<div id="listaCasas" class="n'+Math.min(todo.hogares.length,3)+'">'+todo.hogares.map(function(h){
      var a=h.pausa||h.actual,e=estadoMes(h);
      return '<div class="casaT"><button type="button" class="casaG" data-h="'+esc(h.id)+'">'+Instalacion.dibujar([],a.medidores.map(function(m){var c=!a.principal&&m.id===a.casaRem;return {p:c,i2:c}}).concat(a.principal?[{p:true}]:[]),true)+
        '<span><b>'+esc(h.nombre)+'</b><small>'+cantidadTexto(a)+'</small><em'+(e.ok?' class="ok"':'')+'>'+e.t+'</em></span></button><button type="button" class="tacho" data-e="'+esc(h.id)+'" title="Eliminar" aria-label="Eliminar '+esc(h.nombre)+'">'+ic('basura')+'</button></div>'}).join('')+
      '</div><p id="masCasas" aria-hidden="true">Desliza para ver más ↓</p>';
    var t=v.querySelector('.casaT');t.appendChild(tema);
    t.insertAdjacentHTML('beforeend','<button type="button" id="agregarHogar" title="Agregar casa" aria-label="Agregar casa">'+ic('casa-mas')+'</button>');
    pintarRecordatorio(v);
    $('listaCasas').onscroll=avisoMas;avisoMas();
    v.querySelectorAll('[data-h]').forEach(function(b){b.onclick=function(){
      usarHogar(todo.hogares.find(function(x){return x.id===b.dataset.h}));ir('mes')}});
    v.querySelectorAll('[data-e]').forEach(function(b){b.onclick=function(){
      pedirEliminar(todo.hogares.find(function(x){return x.id===b.dataset.e}))}});
    $('agregarHogar').onclick=pedirHogar;
  }

  /* ---------- Eliminar ---------- */
  /* La copia que quedó de la 0.4 se borra solo si es de esta casa (mismos remarcadores). */
  function olvidarCopiaVieja(h){
    try{
      var d=JSON.parse(localStorage.getItem(CLAVE_VIEJA)),ids={};if(!d)return;
      [h.actual,h.pausa].concat(h.historial).forEach(function(m){if(m)m.medidores.forEach(function(x){ids[x.id]=1})});
      if([d.actual].concat(d.historial||[]).some(function(m){return m&&m.medidores.some(function(x){return ids[x.id]})}))localStorage.removeItem(CLAVE_VIEJA);
    }catch(e){}
  }
  function mesesTexto(k){return k===1?'1 mes guardado':k+' meses guardados'}
  function pedirEliminar(h){
    var d=$('dlgEliminar'),k=h.historial.length;
    d.classList.remove('final');
    $('elimCuerpo').innerHTML=ic('alerta').replace('class="ic"','class="ic alerta"')+'<h2 id="elimTitulo">Vas a eliminar '+esc(h.nombre)+'</h2><p>Se perderá para siempre:</p><ul><li>'+cantidadTexto(h.actual)+', con sus lecturas</li>'+
      (k?'<li>Todo el historial: '+mesesTexto(k)+'</li>':'')+'<li>La boleta de '+mesTexto(h.actual.mes).toLowerCase()+'</li></ul>'+
      '<button class="btn peligro" id="elimSeguir">'+ic('basura')+'Eliminar</button><button class="btn" id="elimNo">Cancelar</button>';
    $('elimNo').onclick=function(){d.close()};
    $('elimSeguir').onclick=function(){
      d.classList.add('final');d.scrollTop=0;
      $('elimCuerpo').innerHTML=ic('alerta').replace('class="ic"','class="ic alerta"')+'<h2 id="elimTitulo">¿Estás seguro de que quieres eliminar '+esc(h.nombre)+'?</h2><p>Se borrará todo su registro. No hay forma de recuperarlo.</p>'+
        '<button class="btn" id="elimNo">No, conservar la casa</button><button class="btn peligro" id="elimSi">'+ic('basura')+'Sí, eliminar para siempre</button>';
      $('elimNo').onclick=function(){d.close()};$('elimSi').onclick=function(){d.close();eliminarCasa(h)};
      $('elimNo').focus();
    };
    d.showModal();$('elimNo').focus();
  }
  function eliminarCasa(h){
    var i=todo.hogares.indexOf(h),quedan=todo.hogares.length-1,nombre=h.nombre,suyas=[h.id+'|mes',h.id+'|corregir'].concat(clavesFoto(h.id+'|mes',h.actual,h.pausa),clavesFoto(h.id+'|corregir',h.actual));
    if(!quedan){
      olvidarCopiaVieja(h);Boletas.borrar(suyas);
      try{localStorage.removeItem(CLAVE);localStorage.removeItem(CLAVE_VIEJA)}catch(e){}
      primera=true;datos=hogar('Mi hogar',2);todo={activo:datos.id,hogares:[datos]};abierto=null;
      pintarHogarActual();pintarMes();ir('casas');pedirHogar();avisar(nombre+' fue eliminada');return;
    }
    var antes=todo.activo;
    todo.hogares.splice(i,1);if(h===datos)todo.activo=todo.hogares[0].id;
    if(!guardar()){todo.hogares.splice(i,0,h);todo.activo=antes;return}
    olvidarCopiaVieja(h);Boletas.borrar(suyas);if(h===datos)datos=todo.hogares[0];abierto=null;
    pintarHogarActual();pintarMes();ir('casas');avisar(nombre+' fue eliminada');
  }
  function borrarHistorial(){
    var k=datos.historial.length;
    confirmar('¿Borrar el historial de '+datos.nombre+'? Se perderán '+mesesTexto(k)+' y no se pueden recuperar.\n\nLa casa, sus remarcadores y '+mesTexto(datos.actual.mes).toLowerCase()+' no cambian.','Borrar historial',function(){
      var antes=datos.historial;datos.historial=[];
      if(!guardar()){datos.historial=antes;return}
      olvidarCopiaVieja({actual:datos.actual,historial:antes});pintarAjustes();avisar('Historial borrado');
    });
  }
  /* ---------- Copia de datos (de todas las casas) ---------- */
  function hoy(){var d=new Date();return mesHoy()+'-'+('0'+d.getDate()).slice(-2)}
  function fechaTexto(f){return +f.slice(8)+' de '+mesTexto(f.slice(0,7)).toLowerCase().replace(' ',' de ')}
  function diasDesde(f){return Math.round((new Date(hoy()+'T12:00')-new Date(f+'T12:00'))/864e5)}
  function copiaHecha(){
    todo.copia=hoy();delete todo.copiaLuego;guardar();$('dlgCopia').close();
    if(!$('v-ajustes').hidden)pintarAjustes();if(!$('v-casas').hidden)pintarCasas();
  }
  function hacerCopia(){
    var f=Copia.crear(todo,APP_VERSION,hoy()),puede=navigator.canShare&&navigator.canShare({files:[f]});
    $('copiaCuerpo').innerHTML='<h2 id="copiaTitulo">Guardar copia</h2><p>Es un archivo con '+(todo.hogares.length===1?'tu casa':'tus '+todo.hogares.length+' casas')+', sus lecturas y sus meses guardados. No incluye el PDF ni la foto de la boleta.</p><p class="nota">No tiene clave: quien lo abra podrá ver tus consumos y montos.</p>'+
      (puede?'<button class="btn" id="copiaEnviar">'+ic('compartir')+'Enviar a Drive, correo o WhatsApp</button>':'')+
      '<button class="btn'+(puede?' sec':'')+'" id="copiaBajar">'+ic('guardar')+'Guardar en este equipo</button><button class="btn sec" id="copiaNo">Cancelar</button>';
    if(puede)$('copiaEnviar').onclick=function(){
      navigator.share({files:[f]}).then(function(){copiaHecha();avisar('Copia enviada')},function(e){if(e.name!=='AbortError'){bajar(f);copiaHecha();avisar('Copia guardada en Descargas')}})};
    $('copiaBajar').onclick=function(){bajar(f);copiaHecha();avisar('Copia guardada en Descargas')};
    $('copiaNo').onclick=function(){$('dlgCopia').close()};
    $('dlgCopia').showModal();
  }
  function elegirCopia(){$('archivoCopia').click()}
  $('traerCopia').onclick=elegirCopia;
  $('archivoCopia').onchange=function(){
    var f=this.files[0];this.value='';if(!f)return;
    $('hogarError').textContent='';
    Copia.leer(f).then(primera?function(c){usarCopia(c.datos)}:ofrecerCopia).catch(function(e){
      if(primera)$('hogarError').textContent=e.aviso;else avisar(e.aviso)});
  };
  function usarCopia(nuevo){
    var antes=todo;todo=nuevo;
    if(!guardar()){todo=antes;return false}
    primera=false;datos=todo.hogares.find(function(h){return h.id===todo.activo})||todo.hogares[0];abierto=null;
    ['dlgHogar','dlgCopia'].forEach(function(x){if($(x).open)$(x).close()});
    pintarHogarActual();pintarMes();ir('casas');avisar('Copia recuperada');return true;
  }
  function ofrecerCopia(c){
    var s=Copia.sumar(todo,c.datos),nada=!s.casas&&!s.meses,y=[];
    if(s.casas)y.push(s.casas===1?'1 casa':s.casas+' casas');if(s.meses)y.push(s.meses===1?'1 mes':s.meses+' meses');
    function resumen(t){return '<ul>'+t.hogares.map(function(h){return '<li>'+esc(h.nombre)+': '+(h.historial.length?mesesTexto(h.historial.length):'sin meses guardados')+'</li>'}).join('')+'</ul>'}
    $('copiaCuerpo').innerHTML='<h2 id="copiaTitulo">Recuperar copia</h2><p>'+(c.fecha?'Copia del '+fechaTexto(c.fecha)+'. ':'')+'Trae:</p>'+resumen(c.datos)+
      '<div role="radiogroup" aria-labelledby="copiaTitulo"><label class="op"><input type="radio" name="modo" value="sumar"'+(nada?' disabled':' checked')+'><span><strong>Agregar lo que falta</strong><small>'+(nada?'No falta nada: ya tienes todas estas casas y meses.':'Suma '+y.join(' y ')+'. Lo que ya tienes no cambia.')+'</small></span></label>'+
      '<label class="op"><input type="radio" name="modo" value="todo"><span><strong>Reemplazar todo</strong><small>Este equipo queda igual a la copia. Se borra lo que tienes ahora.</small></span></label></div>'+
      '<button class="btn" id="copiaSi">Recuperar</button><button class="btn sec" id="copiaNo">Cancelar</button>';
    var b=$('copiaSi');b.disabled=nada;
    $('copiaCuerpo').querySelectorAll('[name=modo]').forEach(function(x){x.onchange=function(){b.disabled=false}});
    $('copiaNo').onclick=function(){$('dlgCopia').close()};
    b.onclick=function(){
      if($('copiaCuerpo').querySelector('[name=modo]:checked').value==='sumar'){usarCopia(s.datos);return}
      confirmar('¿Reemplazar todo lo que hay en este equipo? No se puede deshacer.\n\nSe borrará:\n'+todo.hogares.map(function(h){return '• '+h.nombre+': '+(h.historial.length?mesesTexto(h.historial.length):'sin meses guardados')}).join('\n')+'\n\nQuedará solo lo de la copia.','Reemplazar todo',function(){
        if(usarCopia(c.datos))Boletas.limpiar([]).then(pintarBoletaGuardada)});
    };
    $('dlgCopia').showModal();
  }
  /* Aviso en Casas: hay meses guardados y ninguna copia en los últimos 30 días. "Después" lo calla una semana. */
  function pintarRecordatorio(v){
    if(!todo.hogares.some(function(h){return h.historial.length})||todo.copia&&diasDesde(todo.copia)<=30||todo.copiaLuego&&diasDesde(todo.copiaLuego)<7)return;
    var d=document.createElement('div');d.id='recordatorio';
    d.innerHTML='<p>'+(todo.copia?'Tu última copia de datos es de hace '+diasDesde(todo.copia)+' días.':'Todavía no tienes una copia de tus datos.')+'</p><div><button type="button" id="recSi">Guardar copia</button><button type="button" id="recNo">Después</button></div>';
    v.insertBefore(d,v.firstChild);
    $('recSi').onclick=hacerCopia;
    $('recNo').onclick=function(){todo.copiaLuego=hoy();guardar();d.remove();avisoMas()};
  }
  function pintarAjustes(){
    var v=$('v-ajustes'),a=datos.actual;
    if(datos.pausa){
      v.innerHTML='<h2>'+ic('ajustes')+'Ajustes</h2><div class="tarjeta"><p class="nota">Estás corrigiendo '+mesTexto(a.mes).toLowerCase()+'. Termina o cancela la corrección para cambiar los ajustes.</p><button class="btn" id="volverMes">Volver a Mes</button></div>';
      $('volverMes').onclick=function(){ir('mes')};return;
    }
    v.innerHTML='<h2>'+ic('ajustes')+'Ajustes</h2><div class="tarjeta"><h3>'+ic('casa')+'Esta casa</h3>'+
      '<label class="campo"><span>Nombre</span><input id="nomHogar" maxlength="30" autocomplete="off"></label>'+
      (simulando?'':'<label class="campo"><span>N° de cliente</span><small>Está en la boleta. Te aviso si cargas la de otra casa.</small><input id="cliHogar" inputmode="numeric" maxlength="15" autocomplete="off" placeholder="Sin número todavía"></label><p class="estado mal" id="cliError" role="alert"></p>')+
      '<p class="pregunta">Remarcadores</p><div id="listaMed">'+a.medidores.map(function(m,i){
        return '<div class="cab">'+ic('medidor')+'<input maxlength="30" autocomplete="off" aria-label="Nombre del remarcador '+(i+1)+'">'+
          (a.medidores.length>1?'<button class="quitar">'+ic('quitar')+'Quitar</button>':'')+'</div>'}).join('')+'</div>'+
      (a.medidores.length<MAX?'<button class="btn sec" id="agregar">'+ic('mas')+'Agregar remarcador</button>':'')+
      '<p class="pregunta" id="pregPri">¿La casa principal tiene remarcador?</p><div role="radiogroup" aria-labelledby="pregPri">'+
      [['no','No tiene','Paga la diferencia: los kWh que no marcan los remarcadores, y su parte de los servicios comunes.'],['si','Sí tiene','Paga lo que marca el suyo.'],['nohay','No hay casa principal','La boleta se cobra solo a los remarcadores.']].filter(function(o){return o[0]!=='nohay'||tipoPrincipal(a)==='nohay'}).map(function(o){
        return '<label class="op"><input type="radio" name="pri" value="'+o[0]+'"'+(tipoPrincipal(a)===o[0]?' checked':'')+'><span><strong>'+o[1]+'</strong><small>'+o[2]+'</small></span></label>'}).join('')+'</div>'+
      '<label class="campo" id="campoCual"'+(tipoPrincipal(a)==='si'?'':' hidden')+'><span>¿Cuál es el suyo?</span><select id="cualRem">'+a.medidores.map(function(m){
        return '<option value="'+esc(m.id)+'"'+(m.id===a.casaRem?' selected':'')+'>'+esc(m.nombre)+'</option>'}).join('')+'</select></label></div>'+
      (simulando?'':'<div class="tarjeta"><h3>'+ic('boleta')+'Boleta</h3><label class="interruptor"><input type="checkbox" id="revObliga"'+(todo.revisionOpcional?'':' checked')+'><span><strong>Revisión obligatoria de la boleta</strong><small>Hay que confirmar cada dato, paso a paso, antes de usar un PDF o una foto. Vale para todas tus casas.</small></span></label>'+'</div>')+
      (simulando?'':'<div class="tarjeta"><h3>'+ic('guardar')+'Copia de datos</h3><p class="nota">Tus casas y meses están solo en este equipo. '+(todo.copia?'Última copia: '+fechaTexto(todo.copia)+'.':'Todavía no has guardado una copia.')+'</p><button class="btn" id="hacerCopia">'+ic('guardar')+'Guardar copia</button><button class="btn sec" id="recuperarCopia">'+ic('recuperar')+'Recuperar copia</button></div>')+
      (simulando?'':'<div class="tarjeta"><h3>'+ic('simular')+'Simular</h3><p class="nota">Prueba un cálculo con números de ejemplo. No se guarda ni cambia tus datos.</p><button class="btn sec" id="simular">Empezar simulación</button></div>')+
      (simulando||!datos.historial.length?'':'<div class="tarjeta"><h3>'+ic('basura')+'Borrar datos</h3><button class="btn borrar" id="borrarHistorial">Borrar solo el historial</button></div>')+
      '<button class="btn" id="volverMes">Volver a Mes</button>';
    var nh=$('nomHogar');nh.value=datos.nombre;
    nh.oninput=function(){datos.nombre=nh.value.trim()||'Mi hogar';guardar();pintarHogarActual()};
    nh.onblur=function(){nh.value=datos.nombre};
    var nc=$('cliHogar');
    if(nc){
      nc.value=datos.cliente||'';
      nc.onchange=function(){
        var c=digitos(nc.value),o=c&&todo.hogares.find(function(h){return h!==datos&&igualNum(h.cliente,c)});
        $('cliError').textContent=o?'Ese número ya es de '+o.nombre+'.':'';
        if(!o){if(c){datos.cliente=c;if(datos.actual.cliente)datos.actual.cliente=c}else delete datos.cliente;delete datos.clienteNuevo;guardar()}
        nc.value=datos.cliente||'';
      };
    }
    v.querySelectorAll('#listaMed .cab').forEach(function(c,i){
      var m=a.medidores[i],n=c.querySelector('input'),q=c.querySelector('.quitar');
      n.value=m.nombre;
      n.oninput=function(){m.nombre=n.value.trim()||nombreBase(a,i);guardar();$('cualRem').options[i].textContent=m.nombre};
      n.onblur=function(){n.value=m.nombre};
      if(q)q.onclick=function(){confirmar('¿Quitar "'+m.nombre+'" y sus lecturas? Los meses guardados no cambian.','Quitar',function(){
        a.medidores.splice(a.medidores.indexOf(m),1);if(m.id===a.casaRem)delete a.casaRem;guardar();pintarAjustes()})};
    });
    if($('agregar'))$('agregar').onclick=function(){
      var pr=a.principal||a.casaRem,n=a.medidores.length+(a.casaRem?0:1);
      while(a.medidores.some(function(m){return m.nombre===base(pr)+n}))n++;
      a.medidores.push(medidor(n,pr));guardar();pintarAjustes();
    };
    v.querySelectorAll('[name=pri]').forEach(function(x){x.onchange=function(){
      ponerPrincipal(a,x.value,$('cualRem').value);guardar();$('campoCual').hidden=x.value!=='si'}});
    $('cualRem').onchange=function(){ponerPrincipal(a,'si',this.value);guardar()};
    if($('revObliga'))$('revObliga').onchange=function(){if(this.checked)delete todo.revisionOpcional;else todo.revisionOpcional=true;guardar()};
    if($('hacerCopia')){$('hacerCopia').onclick=hacerCopia;$('recuperarCopia').onclick=elegirCopia}
    if($('simular'))$('simular').onclick=simular;
    if($('borrarHistorial'))$('borrarHistorial').onclick=borrarHistorial;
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

  /* ---------- Botón atrás del celular ----------
     Cada pantalla, ventana y paso de la boleta ocupa un lugar en el historial del navegador; atrás retrocede uno.
     Lo que se abra o cierre con los botones de la app se empareja solo, así que las pantallas nuevas no necesitan nada especial. */
  var pantallas=[],ventanas=[],lugar=0,esperando=0,turno=0;
  /* Al recargar se parte en el inicio: este punto pasa a ser el primero. */
  if(history.state&&history.state.n)history.replaceState({n:0},'');
  function anotarPantalla(v){
    var k=v==='historial'&&abierto?abierto:'',i=pantallas.findIndex(function(p){return p.v===v&&p.k===k});
    /* Volver a una pantalla ya visitada no alarga el camino: así atrás nunca da vueltas en círculo. */
    if(v==='casas')pantallas=[];else if(i>=0)pantallas.length=i+1;else pantallas.push({v:v,k:k});
    emparejar();
  }
  function profundidad(){
    var n=pantallas.length+ventanas.filter(function(d){return !(primera&&d.id==='dlgHogar')}).length;
    return n+($('dlgBoleta').open&&leida&&leida.e>=0?Math.min(leida.e,etapas().length)+1+($('cVolver')?1:0):0);
  }
  function emparejar(){if(!turno)turno=setTimeout(function(){turno=0;alinear()},0)}
  function alinear(){
    if(esperando)return;
    var n=profundidad();
    while(lugar<n)history.pushState({n:++lugar},'');
    if(lugar>n){
      esperando=setTimeout(function(){esperando=0;lugar=(history.state&&history.state.n)||0},3000);
      history.go(n-lugar);
    }
  }
  function cerrarVentana(d){if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()}
  function unoAtras(){
    var d=ventanas[ventanas.length-1];
    if(d){cerrarVentana(d);ventanas=ventanas.filter(function(x){return x.open});return}
    if(!pantallas.length)return;
    pantallas.pop();
    var p=pantallas[pantallas.length-1]||{v:'casas',k:''};abierto=p.k||null;ir(p.v);
  }
  addEventListener('popstate',function(e){
    lugar=(e.state&&e.state.n)||0;
    if(esperando){clearTimeout(esperando);esperando=0}
    else for(var i=profundidad()-lugar;i>0;i--)unoAtras();
    emparejar();
  });
  (function(){
    var ds=document.querySelectorAll('dialog'),o=new MutationObserver(function(){
      ventanas=ventanas.filter(function(d){return d.open});
      ds.forEach(function(d){if(d.open&&ventanas.indexOf(d)<0)ventanas.push(d)});
      emparejar();
    });
    /* El cierre lo maneja la app: si lo hiciera el navegador, dos "atrás" seguidos perderían la revisión de la boleta. */
    ds.forEach(function(d){d.setAttribute('closedby','none');o.observe(d,{attributes:true,attributeFilter:['open']})});
    o.observe($('revCuerpo'),{childList:true});
    if('closedBy' in HTMLDialogElement.prototype)document.addEventListener('keydown',function(e){
      var d=ventanas[ventanas.length-1];if(e.key==='Escape'&&d&&!e.defaultPrevented){e.preventDefault();cerrarVentana(d)}});
  })();

  /* ---------- Navegación e inicio ---------- */
  function ir(v){
    /* Las casas son datos reales: al ir a verlas, la simulación termina. */
    if(v==='casas'&&simulando){simulando=false;usarHogar(todo.hogares.find(function(h){return h.id===todo.activo})||todo.hogares[0])}
    ['casas','mes','resultado','historial','ajustes'].forEach(function(x){$('v-'+x).hidden=x!==v});
    if(v==='ajustes')$('ajustes').setAttribute('aria-current','page');else $('ajustes').removeAttribute('aria-current');
    document.querySelectorAll('nav button').forEach(function(b){if(b.dataset.ir===v)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
    var c=v==='casas';$('hogarActual').hidden=c;
    pintarBanda();if(c)$('banda').hidden=true;
    $('ajustes').hidden=c;document.querySelector('nav').hidden=c;document.body.classList.toggle('inicio',c);
    if(c)pintarCasas();else guardarTema();
    if(v==='mes'){recoger();pintarCliente();pintarMedidores()}
    if(v==='ajustes')pintarAjustes();
    if(v==='resultado')pintarResultado();
    if(v==='historial')pintarHistorial();
    anotarPantalla(v);scrollTo(0,0);
  }
  document.querySelectorAll('nav button').forEach(function(b){b.onclick=function(){abierto=null;ir(b.dataset.ir)}});
  document.querySelectorAll('[data-nombre]').forEach(function(e){e.textContent=APP_NAME});
  document.querySelectorAll('[data-version]').forEach(function(e){e.textContent='Versión '+APP_VERSION});
  pintarHogarActual();pintarMes();ir('casas');recibirBoleta();
  setTimeout(function(){var s=$('splash');s.classList.add('fuera');setTimeout(function(){s.remove();if(primera)pedirHogar();alIniciar()},450)},1500);
  if('serviceWorker' in navigator)addEventListener('load',function(){navigator.serviceWorker.register('sw.js?v='+APP_VERSION).catch(function(){})});
})();
