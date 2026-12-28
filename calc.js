/* Cálculos de Remarcador: las mismas fórmulas de la hoja "LUZ 3" del Excel. */
(function(root){
  var CARGOS=[
    {id:'admin',label:'Administración del servicio'},
    {id:'transporte',label:'Transporte de electricidad'},
    {id:'arriendo',label:'Arriendo de medidor'},
    {id:'sencilloMas',label:'Cargo para facilitar el pago en sencillo'},
    {id:'sencilloMenos',label:'Descuento para facilitar el pago en sencillo',resta:true,ayuda:'Solo el ajuste por sencillo. Los demás descuentos van en Otros.'},
    {id:'interes',label:'Interés'}
  ];
  function esNum(v){return typeof v==='number'&&isFinite(v)}
  /* Evita restos de decimales binarios (0,1+0,2) al comparar kWh. */
  function limpio(n){return Math.round(n*1e6)/1e6}

  /* F11, más los "Otros" que trae la boleta de vez en cuando (subsidio, saldo anterior…) */
  function sumarDetalle(m){
    var c=m.cargos||{};
    return CARGOS.reduce(function(s,x){return s+(x.resta?-1:1)*(c[x.id]||0)},0)+
      (m.otros||[]).reduce(function(s,x){return s+(x.resta?-1:1)*(x.monto||0)},0);
  }

  /* guardado = mes del historial: se muestra tal como se guardó, sin exigir el detalle (obligatorio desde la 0.2). */
  /* m = {kwh, elec, total, cargos:{}, otros:[{nombre,monto,resta}], medidores:[{id,nombre,anterior,actual}],
     reparto:{a:'todos'|id|[ids], kwh}, principal:true si el resto de la boleta lo paga la casa principal,
     casaRem:id del remarcador de la casa principal, si tiene, sinPrincipal:true si no hay casa principal} ; vacío = null */
  function calcular(m,guardado){
    var r={falta:[],errores:[],completo:false,medidores:[]},n=m.medidores.length+(m.principal?1:0);
    r.partes=n;
    if(!esNum(m.kwh))r.falta.push('kWh de la boleta');
    else if(m.kwh<=0)r.errores.push('Los kWh de la boleta deben ser mayores que 0.');
    if(!esNum(m.elec))r.falta.push('Costo de la electricidad');
    if(!esNum(m.total))r.falta.push('Total de la boleta');
    if(esNum(m.elec)&&esNum(m.total)){
      r.comunes=m.total-m.elec;                       /* A11 = A8-B6 */
      r.comunesCadaUno=r.comunes/n;                   /* C11 = A11/B11 */
    }
    if(esNum(m.elec)&&m.kwh>0)r.costoKwh=m.elec/m.kwh; /* C6 = B6/A6 */

    var c=m.cargos||{};
    r.cargosFaltan=CARGOS.filter(function(x){return !esNum(c[x.id])});
    r.otrosFaltan=(m.otros||[]).filter(function(x){return !x.nombre||!esNum(x.monto)}).length;
    r.detalle=sumarDetalle(m);
    r.detalleDif=esNum(r.comunes)&&!r.cargosFaltan.length&&!r.otrosFaltan?Math.round(r.comunes-r.detalle):null;
    if(!guardado){
      r.cargosFaltan.forEach(function(x){r.falta.push(x.label+' (0 si no viene en la boleta)')});
      if(r.otrosFaltan)r.falta.push('Nombre y monto en Otros');
      if(r.detalleDif)r.errores.push('El detalle suma '+pesos(r.detalle)+' y los servicios comunes son '+pesos(r.comunes)+
        ': hay '+pesos(Math.abs(r.detalleDif))+' de diferencia. Deben cuadrar para hacer la división.');
    }

    /* La boleta está lista cuando tiene todos sus datos y el detalle cuadra. */
    r.boletaLista=!r.falta.length&&!r.errores.length;
    m.medidores.forEach(function(x){
      var o={id:x.id,nombre:x.nombre,anterior:x.anterior,actual:x.actual};
      if(!m.principal&&x.id===m.casaRem)o.casa=true;
      if(!esNum(x.anterior))r.falta.push('Lectura anterior de '+x.nombre);
      if(!esNum(x.actual))r.falta.push('Lectura actual de '+x.nombre);
      if(esNum(x.anterior)&&esNum(x.actual)){
        o.consumo=limpio(x.actual-x.anterior);        /* C17 */
        if(o.consumo<0){o.menor=true;r.errores.push('La lectura actual de '+x.nombre+' es menor que la anterior.')}
      }
      r.medidores.push(o);
    });
    r.completo=!r.falta.length&&!r.errores.length;
    if(!r.completo)return r;

    r.kwhRemarcadores=limpio(r.medidores.reduce(function(s,o){return s+o.consumo},0)); /* C23 */
    r.sinRegistrar=limpio(m.kwh-r.kwhRemarcadores)||0;
    /* La casa principal no tiene remarcador: consume lo que queda de la boleta. Si los remarcadores la superan, no le queda nada y sobra la diferencia. */
    if(m.principal){
      r.medidores.push({id:'principal',principal:true,nombre:'Casa principal',consumo:Math.max(0,r.sinRegistrar)});
      r.resto=Math.max(0,r.sinRegistrar);
      r.sinRegistrar=Math.min(0,r.sinRegistrar);
    }
    /* El reparto vale solo para la diferencia con que se autorizó: si cambia una lectura, hay que decidir de nuevo. */
    var p=m.reparto,dif=r.sinRegistrar||r.resto||0,a=p&&dif&&p.kwh===dif?(p.a==='todos'?r.medidores.filter(function(o){return !o.principal||dif>0}):r.medidores.filter(function(o){return [].concat(p.a).indexOf(o.id)>=0})):[];
    /* Si los remarcadores suman más que la boleta, la parte es un descuento; nadie puede quedar bajo cero. */
    if(a.some(function(o){return o.consumo+dif/a.length<0}))a=[];
    a.forEach(function(o){o.extra=dif/a.length});
    /* Repartir lo que quedaba para la casa principal: ella lo entrega y conserva solo su parte. */
    if(a.length&&r.resto){
      r.medidores.forEach(function(o){if(o.principal)o.extra=limpio((o.extra||0)-dif)});
      r.sinRegistrar=dif;
    }
    r.repartido=a.length>0;r.repartidoA=r.repartido&&p.a!=='todos'?a.map(function(o){return o.nombre}):null;

    r.totalRemarcadores=0;
    r.medidores.forEach(function(o){
      o.pagoKwh=(o.consumo+(o.extra||0))*r.costoKwh;  /* C18 */
      o.comunes=r.comunesCadaUno;                     /* C19 */
      o.total=o.pagoKwh+o.comunes;                    /* C20 */
      r.totalRemarcadores+=o.total;                   /* C22 */
    });
    r.faltaPesos=Math.round(m.total-r.totalRemarcadores)||0; /* C25 */
    r.faltaKwh=r.repartido?0:r.sinRegistrar;          /* C26 */
    return r;
  }

  function miles(s){return s.replace(/\B(?=(\d{3})+(?!\d))/g,'.')}
  function num(n,dec){
    var s=Math.abs(n).toFixed(dec||0).split('.'),d=(s[1]||'').replace(/0+$/,'');
    var t=miles(s[0])+(d?','+d:'');
    return (n<0&&/[1-9]/.test(t)?'-':'')+t;
  }
  function pesos(n,dec){var t=num(n,dec);return t[0]==='-'?'-$'+t.slice(1):'$'+t}
  function kwh(n){return num(n,2)}

  /* Pesos: enteros; el punto es separador de miles. */
  function leerPesos(t){
    t=String(t).split(',')[0].replace(/\D/g,'');
    return t===''?null:Number(t);
  }
  /* Lecturas: coma decimal. Un punto seguido de 3 cifras son miles (1.115); si no, decimal (12.5). */
  function leerKwh(t){
    t=String(t).replace(/[^\d.,]/g,'');
    if(!/\d/.test(t))return null;
    if(t.indexOf(',')>=0)t=t.replace(/\./g,'').replace(',','.').replace(/,/g,'');
    else if(/^\d{1,3}(\.\d{3})+$/.test(t))t=t.replace(/\./g,'');
    var n=parseFloat(t);
    return isFinite(n)?Math.round(n*100)/100:null;
  }
  var api={CARGOS:CARGOS,calcular:calcular,sumarDetalle:sumarDetalle,pesos:pesos,kwh:kwh,leerPesos:leerPesos,leerKwh:leerKwh};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Calc=api;
})(this);
