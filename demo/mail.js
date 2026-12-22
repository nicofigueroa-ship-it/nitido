// Invented mail for the demo and for tests. h = hours ago. f: "me" means sent by the user.
const HTML_NEWS = `<html><body style="background:#f4f4f4"><table width="100%" bgcolor="#ffffff" style="max-width:560px;margin:auto"><tr><td style="padding:24px;font-family:Arial"><img src="https://example.com/pixel.gif"><h1 style="font-size:22px;color:#234">Taller de fotografía nocturna</h1><p>Sábado 16 de enero, 20:30 h, en el mirador. Cupos para 12 personas.</p><p><a href="https://example.com/taller">Ver el programa</a></p></td></tr></table></body></html>`;
const MAIL = [
  {
    t: "Presupuesto cocina",
    msgs: [
      {
        f: "Carolina Reyes",
        h: 74,
        b: "Hola Alex,\n\nTe mando el presupuesto de la cocina con las dos opciones de cubierta. La de cuarzo sube 180 mil, pero la entrega es la misma.\n\n¿Cuál prefieres?\n\nCarolina",
        a: ["Presupuesto cocina v2.pdf"]
      },
      {
        f: "me",
        to: ["Carolina Reyes"],
        h: 50,
        b: "Hola Carolina,\n\nMe gusta la de cuarzo. ¿La instalación está incluida en ese valor?\n\nAlex\n\nEl vie, Carolina Reyes escribió:\n> Te mando el presupuesto de la cocina con las dos opciones de cubierta.\n> ¿Cuál prefieres?"
      },
      {
        f: "Carolina Reyes",
        h: 1.2,
        u: 1,
        b: "Sí, incluye instalación y retiro de la cubierta antigua.\n\nSi me confirmas hoy, alcanzo a agendar al maestro para la primera semana de enero. ¿Te acomoda el martes 5 o el jueves 7?\n\nCarolina\n\nEl sáb, Alex escribió:\n> Me gusta la de cuarzo. ¿La instalación está incluida en ese valor?"
      }
    ]
  },
  {
    t: "Fotos del matrimonio",
    msgs: [
      {
        f: "Javiera Montt",
        h: 4,
        u: 1,
        b: "¡Hola Alex!\n\nVimos la galería anoche con Tomás y nos encantó. ¿Podemos pedir la 48 y la 112 en tamaño grande para enmarcar?\n\nUn abrazo,\nJaviera"
      }
    ]
  },
  {
    t: "Reunión de apoderados",
    msgs: [
      {
        f: "Marcela Soto",
        cc: ["Pedro Lagos"],
        h: 27,
        b: "Estimados:\n\n¿Pueden confirmar si asisten a la reunión del lunes a las 19:00? Necesito el número para reservar la sala.\n\nSaludos,\nMarcela",
        ics: "BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Reunión de apoderados\r\nDTSTART;TZID=America/Santiago:20270104T190000\r\nDTEND;TZID=America/Santiago:20270104T203000\r\nLOCATION:Sala 4\\, Colegio Los Robles\r\nORGANIZER;CN=Marcela Soto:mailto:marcela.soto@example.org\r\nEND:VEVENT\r\nEND:VCALENDAR"
      }
    ]
  },
  {
    t: "Cambio de aceite",
    msgs: [
      {
        f: "Taller Los Aromos",
        h: 78,
        b: "Buenas tardes, el auto ya cumple los 10 mil km. Tenemos hora el miércoles a las 9:00 o el viernes a las 11:00. ¿Cuál le reservo?"
      }
    ]
  },
  {
    t: "Cotización paneles solares",
    msgs: [
      {
        f: "me",
        to: ["Rodrigo Fuentes"],
        h: 122,
        b: "Hola Rodrigo,\n\n¿Me puedes cotizar un sistema de 5 kW para la casa? Te adjunto la última boleta.\n\nGracias,\nAlex",
        a: ["Boleta noviembre.pdf"]
      }
    ]
  },
  {
    t: "Llaves de la cabaña",
    msgs: [
      { f: "Pedro Lagos", h: 60, b: "Alex, ¿las llaves de la cabaña las tienes tú o quedaron donde la Marcela?" },
      { f: "me", to: ["Pedro Lagos"], h: 52, b: "Las tengo yo. ¿Pasas a buscarlas el sábado?" }
    ]
  },
  {
    t: "Tu cartola mensual está disponible",
    msgs: [
      {
        f: "Banco del Valle",
        e: "no-reply@bancodelvalle.example",
        h: 7,
        u: 1,
        b: "Tu cartola de diciembre ya está disponible en el sitio web."
      }
    ]
  },
  {
    t: "Taller de fotografía nocturna",
    msgs: [{ f: "Club Fotográfico", e: "newsletter@clubfoto.example", h: 30, u: 1, html: HTML_NEWS }]
  },
  {
    t: "Tu pedido va en camino",
    msgs: [
      {
        f: "Tienda Austral",
        e: "notificaciones@tiendaaustral.example",
        h: 33,
        b: "Tu pedido sale hoy del centro de distribución y llega entre el martes y el miércoles."
      }
    ]
  },
  {
    t: "Mantención programada del servicio",
    msgs: [
      {
        f: "Internet del Sur",
        e: "avisos@internetdelsur.example",
        h: 130,
        b: "El jueves entre las 02:00 y las 05:00 haremos una mantención en tu sector."
      }
    ]
  },
  {
    t: "Receta del pan de masa madre",
    msgs: [
      {
        f: "Elena Rivas",
        h: 200,
        s: 1,
        b: "Aquí va la receta que me pediste:\n\n500 g de harina\n350 g de agua\n100 g de masa madre\n10 g de sal\n\nReposa toda la noche en el refrigerador."
      },
      { f: "me", to: ["Elena Rivas"], h: 198, b: "¡Gracias! La pruebo este fin de semana." },
      { f: "Elena Rivas", h: 170, b: "Cuéntame cómo queda. Si la masa sale muy blanda, bájale 20 g de agua." }
    ]
  },
  {
    t: "Seguro del auto",
    msgs: [
      {
        f: "Andrés Molina",
        h: 420,
        b: "Hola, te adjunto la propuesta de renovación. Mantiene el deducible y baja la prima un poco.",
        a: ["Propuesta 2027.pdf"]
      },
      { f: "me", to: ["Andrés Molina"], h: 400, b: "Perfecto, renovemos así." },
      { f: "Andrés Molina", h: 396, b: "Listo, queda renovado. Te llega la póliza en estos días." }
    ]
  }
];
const addressOf = (name, e) =>
  e ||
  (name === "me"
    ? "alex@example.com"
    : name
        .normalize("NFD")
        .replace(/[^A-Za-z ]/g, "")
        .toLowerCase()
        .replace(/ /g, ".") + "@example.org");
if (typeof module !== "undefined") module.exports = { MAIL, addressOf };
