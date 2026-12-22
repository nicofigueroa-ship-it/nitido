// The invented mail in English, for the demo in every language other than Spanish.
const MAIL_EN = [
  {
    t: "Kitchen quote",
    msgs: [
      {
        f: "Carol Hayes",
        h: 74,
        b: "Hi Alex,\n\nHere is the quote for the kitchen with both countertops. Quartz costs a little more, but the delivery date is the same.\n\nWhich one do you prefer?\n\nCarol",
        a: ["Kitchen quote v2.pdf"]
      },
      {
        f: "me",
        to: ["Carol Hayes"],
        h: 50,
        b: "Hi Carol,\n\nI like the quartz one. Is installation included in that price?\n\nAlex\n\nOn Fri, Carol Hayes wrote:\n> Here is the quote for the kitchen with both countertops."
      },
      {
        f: "Carol Hayes",
        h: 1.2,
        u: 1,
        b: "Yes, it includes installation and removal of the old countertop.\n\nIf you confirm today, I can book the installer for the first week of January. Does Tuesday 5 or Thursday 7 suit you?\n\nCarol\n\nOn Sun, Alex wrote:\n> I like the quartz one. Is installation included in that price?"
      }
    ]
  },
  {
    t: "Wedding photos",
    msgs: [
      {
        f: "Julia Marsh",
        h: 4,
        u: 1,
        b: "Hi Alex!\n\nWe looked at the gallery last night and we love it. Can we order 48 and 112 in a large size for framing?\n\nBest,\nJulia"
      }
    ]
  },
  {
    t: "Parents' meeting",
    msgs: [
      {
        f: "Martha Stone",
        cc: ["Peter Lake"],
        h: 27,
        b: "Hello everyone,\n\nCan you confirm whether you are coming to the meeting on Monday at 7 pm? I need the number to book the room.\n\nRegards,\nMartha",
        ics: "BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Parents' meeting\r\nDTSTART:20270104T190000\r\nDTEND:20270104T203000\r\nLOCATION:Room 4\\, Oak Grove School\r\nORGANIZER;CN=Martha Stone:mailto:martha.stone@example.org\r\nEND:VEVENT\r\nEND:VCALENDAR"
      }
    ]
  },
  {
    t: "Oil change",
    msgs: [
      {
        f: "Maple Street Garage",
        h: 78,
        b: "Good afternoon, your car is due for its service. We have Wednesday at 9:00 or Friday at 11:00. Which one shall I book?"
      }
    ]
  },
  {
    t: "Solar panel quote",
    msgs: [
      {
        f: "me",
        to: ["Robert Fields"],
        h: 122,
        b: "Hi Robert,\n\nCould you quote a 5 kW system for the house? I attach the latest bill.\n\nThanks,\nAlex",
        a: ["November bill.pdf"]
      }
    ]
  },
  {
    t: "Cabin keys",
    msgs: [
      { f: "Peter Lake", h: 60, b: "Alex, do you have the cabin keys or are they at Martha's?" },
      { f: "me", to: ["Peter Lake"], h: 52, b: "I have them. Will you pick them up on Saturday?" }
    ]
  },
  {
    t: "Your monthly statement is ready",
    msgs: [
      {
        f: "Valley Bank",
        e: "no-reply@valleybank.example",
        h: 7,
        u: 1,
        b: "Your December statement is now available on our website."
      }
    ]
  },
  {
    t: "Night photography workshop",
    msgs: [
      {
        f: "Photo Club",
        e: "newsletter@photoclub.example",
        h: 30,
        u: 1,
        b: "Night photography workshop, Saturday 16 January at 8:30 pm. Bring a tripod and warm clothes."
      }
    ]
  },
  {
    t: "Your order is on its way",
    msgs: [
      {
        f: "Harbour Store",
        e: "notifications@harbourstore.example",
        h: 33,
        b: "Your order leaves the warehouse today and arrives on Tuesday or Wednesday."
      }
    ]
  },
  {
    t: "Sourdough recipe",
    msgs: [
      {
        f: "Helen Rivers",
        h: 200,
        s: 1,
        b: "Here is the recipe you asked for:\n\n500 g flour\n350 g water\n100 g sourdough starter\n10 g salt\n\nLet it rest overnight in the fridge."
      },
      { f: "me", to: ["Helen Rivers"], h: 198, b: "Thank you! I will try it this weekend." },
      { f: "Helen Rivers", h: 170, b: "Tell me how it goes. If the dough is too soft, use 20 g less water." }
    ]
  },
  {
    t: "Car insurance",
    msgs: [
      {
        f: "Andrew Miller",
        h: 420,
        b: "Hi, I attach the renewal offer. It keeps the excess and lowers the premium a little.",
        a: ["Offer 2027.pdf"]
      },
      { f: "me", to: ["Andrew Miller"], h: 400, b: "Great, let's renew." },
      { f: "Andrew Miller", h: 396, b: "Done, it is renewed. The policy will reach you in a few days." }
    ]
  }
];
