export interface Example {
  id: string;
  title: string;
  text: string;
  /** Which input mode this example demonstrates. */
  mode?: "single" | "thread";
}

export const EXAMPLES: Example[] = [
  {
    id: "modern-site",
    title: "Modern website, quickly",
    text: "Build a modern website quickly",
  },
  {
    id: "bakery",
    title: "Bakery online store",
    text: "Hi, I run a small bakery and need an online store for it. Must have 20 products, Razorpay payments and a contact form. It should look clean and professional, like Swiggy. Budget is Rs 40,000 and I need it by 15 January. I will provide the photos. WordPress only. Maybe some other stuff too, etc.",
  },
  {
    id: "fitness-app",
    title: "Fitness app, ASAP",
    text: "We want an app for our gym members to book classes and track workouts. It should be simple and user-friendly with push notifications. Need it ASAP, we have a launch event next month. Budget is flexible but we don't want to overpay.",
  },
  {
    id: "logo",
    title: "Logo for a cafe",
    text: "Need a logo for my cafe. Something nice and creative that pops. I have the cafe name already. Can you send 3 concepts by next Friday?",
  },
  {
    id: "dashboard",
    title: "Sales dashboard",
    text: "Our sales team needs a dashboard that shows revenue, targets and a few other things. It must work on mobile and only managers can see it. Data comes from our Google Sheets. Please deliver in 3 weeks.",
  },
  {
    id: "chat",
    title: "Casual chat message",
    text: "hey! can u make me a website for my yoga classes?? something simple, maybe 4 pages, i'll send the pics. dont want it to be too expensive lol",
  },
  {
    id: "thread",
    title: "Client thread (email)",
    mode: "thread",
    text: [
      "From: Priya Sharma <priya@theloftbakery.in>",
      "Subject: Website for the bakery",
      "",
      "Hi, we need a website for our bakery. It should look clean and modern, like Swiggy. Budget is Rs 40,000 and we must have online payments. We need it by 15 January.",
      "",
      "From: Aviral <04aviral.mishra@gmail.com>",
      "Subject: Re: Website for the bakery",
      "",
      "Thanks Priya. Who will send the photos and the menu text?",
      "",
      "From: Priya Sharma <priya@theloftbakery.in>",
      "Subject: Re: Website for the bakery",
      "",
      "I will provide the photos. Actually the budget is Rs 25,000 now, and can we do it by 20 January instead? Also no online payments for now, we will start with a contact form.",
    ].join("\n"),
  },
];
