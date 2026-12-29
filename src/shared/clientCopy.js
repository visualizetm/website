/* What a client reads in their app (src/clientapp/), in one table: the words of the doors, the portal and its screens, the forms, the
 * tips and Rob's preview of it. In a file of its own so the client app does not carry the admin's words (docs/PORTAL-NEXT-PLAN-OPENING.md);
 * src/shared/copy.js spreads it back in, so COPY.clientApp reads the same everywhere else.
 *
 *   import { CLIENT_COPY as COPY } from '../shared/clientCopy';      under src/clientapp/, then COPY.clientApp as ever
 *   import { COPY } from '../shared/copy';                           everywhere else, and where a screen reads the admin's words too
 */
export const CLIENT_COPY = {
  clientApp: {
    /* The portal as an app (portal revamp): the client's screens, in Rob's first person, never "we". */
    /* Inline forms job: the tips, one short line above a block (Rob can write his own per block; these are the stock ones). */
    tips: {
      hide: 'Hide this tip',
      welcome: 'This is your app for working with me. Everything I need from you shows up here first.',
      form: 'Answer what you can. It saves as you type, so come back anytime. Tap Send to Rob when you\'re done.',
      team: 'Text this link and PIN to your team. They can only add a testimonial, nothing else.',
      ask: 'I need this from you. Type your answer and tap Send to Rob.',
      tasks: 'Tick a box when you finish it. Tap Add to give yourself a reminder or give me a task.',
      steps: 'Tap a step to see what happens there.',
      call: 'The Join button shows up 10 minutes before. Need another time? Message me.',
      pay: 'Tap Pay to pay by card, Apple Pay, Zelle, Cash App or Venmo.',
      files: 'Your files show up here once your project is paid in full.',
    },
    /* Portal next: what a wait says, and a page that did not load. */
    waits: { loading: 'Loading', slow: 'Still loading. Your connection looks slow.', failed: "I couldn't load this page", failedLine: 'Check your connection, then try again. Nothing you did was lost.',
      welcome: (name) => (name ? `Welcome, ${name}.` : 'Welcome.'), showMe: 'Show me around', look: "I'll look around first" },
    /* Portal next: Home and the screens that open over it. */
    now: {
      nextThing: 'The next thing', nextForYou: 'Next for you', pastDue: 'Past due',
      caughtUp: "You're all caught up", caughtUpLabel: 'All caught up', willShow: "I'll put it here when I need something.",
      yourTasks: 'Your tasks', ownList: 'Your own list. Only you tick these.', tasksLeft: (n) => (n > 0 ? `${n} left` : 'All done'), ownLeft: (n) => `${n} on your own list`, addOne: 'Add one',
      atAGlance: 'At a glance', openCall: 'Open our call',
      latest: 'Latest from me', seeAll: 'See all', everything: 'Everything from me', noUpdates: "Nothing new from me yet. I'll post here as things move.",
      partFailed: "This part didn't load. Everything else is fine.", tryAgain: 'Try again',
      backHome: 'Back to Home',
      /* The Approve screen. */
      side: 'Which side', front: 'Front', backSide: 'Back', openArtwork: 'Open the artwork', newTab: 'Opens in a new tab', artwork: (name, side) => `${name}${side ? `, ${side}` : ''}`,
      askChange: 'Ask for a change', approve: 'Approve', approveBar: 'Your answer',
      finalBody: 'This one is final: once it goes, I start on it.', yesApprove: 'Yes, approve it', notYet: 'Not yet',
      approved: "Approved. I'll take it from here.",
      changeSent: 'Sent. I make the change next.', changeSentLine: 'The new version comes back here for your yes.',
      alreadyApproved: 'You approved this one already.', alreadyChange: "You asked for a change on this one. The new version comes back here for your yes.", noApproval: "There's nothing to approve here right now.",
      tooManyAnswers: 'That is a lot of answers. Give it an hour.', failed: 'That did not go through. Try again.',
      /* A task from me. */
      openLink: 'Open the link', messageAbout: 'Message me about this', sendFiles: (sms, mail) => `Photos or files? ${sms && mail ? 'Text or email' : sms ? 'Text' : 'Email'} them to me.`, sentTick: 'Sent. When it is all done, tap I did this.', about: (t) => `About "${t}": `, didThis: 'I did this',
      gotIt: (first) => (first ? `Got it. Thank you, ${first}.` : 'Got it. Thank you.'), takeIt: 'I take it from here.',
      taskDone: 'You did this one already. Thank you.', noTask: "There's nothing to do here right now.", tooManyTicks: 'That is a lot of ticks. Give it a minute.',
      /* The Done screen and the one time it asks about pings. */
      paying: "Already paid? You're done. It says paid here as soon as it lands.",
      done: 'Done', paid: (first) => (first ? `Paid. Thank you, ${first}.` : 'Paid. Thank you.'),
      ping: 'Want a ping when the next one is ready?', pingOn: 'Turn on alerts', pingNo: 'Not now', pingIos: 'On an iPhone, pings need the app on your Home Screen first.', pingOk: 'Got it',
      /* Our call. */
      ourCall: 'Our next call', joinSoon: 'The Join button shows up here 10 minutes before.', addCalendar: 'Add to calendar', calendarAdded: 'Added to your calendar.',
      joinCall: 'Join the call', noCall: 'No call booked yet.', askTimeLine: "Pick a time that works. I confirm it, then Google emails you the invite.", askThis: 'Ask for this time',
      asked: (when) => `You asked for ${when}. I'll confirm it, then Google emails you the invite.`, timeGone: 'That time just went. Pick another.',
      noTimes: 'No open times this week.', noTimesLine: "Message me and I'll find one.", timesFailed: 'I could not load my open times.', timesFailedLine: 'Check your connection and try again.',
      openTimes: 'Open times', bookingPage: 'Open my booking page',
      /* The sheets. */
      readEvery: 'I read every one myself', sent: 'Sent. I read every one.', changeFollow: 'Sent. Follow it on the Project page.', hintOf: (n, max) => `${n} of ${max}.`, tooLong: (n) => `${n} letter${n === 1 ? '' : 's'} too long for this one. Shorten it a little.`,
      noPay: 'No way to pay here yet.', noPayLine: "Message me and I'll send you a link.",
      addedForMe: 'Added. It is on my list.', taskHelp: 'Pick Rob and it goes on my list.', workingOn: "What I'm working on",
    },
    /* Portal next: Project, Money, Files, You and what You opens. */
    pages: {
      failed: 'That did not go through. Try again.',
      /* Project */
      where: 'Where we are',
      round: (n, m) => `Round ${n} of ${m}`,
      rounds: (m) => `${m} round${m === 1 ? '' : 's'} of changes`, roundsTitle: 'Rounds of changes', roundsLeft: (n) => `${n} round${n === 1 ? '' : 's'} left.`, lastRound: 'This is your last included round.',
      next: 'What happens next',
      approve: 'Take a look at these', sentOn: (day) => `Sent ${day}`,
      requests: 'Your requests',
      requestsFailed: "I couldn't load your requests.",
      reqStatus: { new: 'I have it', working: 'I am on it', need_info: 'I need more info', done: 'Done' }, siteOpen: 'Open',
      asked: 'I asked:', said: (t) => `You said: ${t}`,
      answer: 'Your answer', sendAnswer: 'Send my answer', answerFirst: 'Write your answer first.',
      answered: 'Sent. I have your answer.', answeredGone: 'You already answered that one.',
      moreDone: (n) => `Show ${n} more done`,
      sentBack: (t) => (t ? `You asked for changes: ${t}` : 'You asked for changes'),
      siteAsk: (day, pic) => ['Your website', day, pic ? 'with a picture' : ''].filter(Boolean).join(', '),
      get: 'What you get', isDone: ', done', notDone: ', not done yet',
      site: 'Your website', visit: 'Visit site', change: 'Request a change',
      showing: 'Concepts and your page', concepts: 'Concepts', show: 'Your page on my site', showLine: 'Your work, for everyone to see',
      approved: 'Things you approved', approvedOn: (day) => `You approved this${day ? ` ${day}` : ''}`,
      answers: 'Your answers', lookOver: 'Look it over, or change an answer', sendMore: 'Send another', halfDone: (a, t) => `${a} of ${t} answered, not sent yet`,
      /* Money */
      due: (n, late) => (n === 1 ? `One payment is ${late ? 'past due' : 'due'}.` : `${n} payments are due${late ? `, ${late} past due` : ''}.`),
      paidUp: 'You are paid up.',
      owe: 'What you owe', dueNow: 'Due now', dueToday: 'Due today', dueTomorrow: 'Due tomorrow', dueOn: (day) => `Due ${day}`, wasDue: (day) => `Was due ${day}`, pastDue: 'Past due',
      pay: (amt) => `Pay ${amt}`, payRow: 'Pay', payFor: (what, amt) => `Pay for ${what}, ${amt}`,
      clear: 'Nothing owed right now', nextOne: (amt, day) => `The next one is ${amt}${day ? ` on ${day}` : ''}.`, payEarly: 'Pay it early',
      alsoDue: 'Also due', open: 'Due',
      plan: 'Your payment plan', planPaid: (n, of) => `${n} of ${of} paid`, planNext: (amt, when) => `${amt} is next${when ? `, ${when}` : ''}.`, planLate: (amt, day) => (day ? `${amt} was due ${day}.` : `${amt} is past due.`),
      paid: 'Paid', paidOf: (paid, total) => `${paid} paid of ${total}`, showAll: (n) => `Show all ${n}`, showFewer: 'Show fewer',
      monthly: 'Every month', renewsOn: (day) => `Renews on ${day}.`, cancel: (n) => `Cancel with ${n} days notice.`, paused: (name) => `${name} is paused.`,
      after: 'After launch', afterLine: 'Keep it running once it is live. Cancel any time with 30 days notice.', aMonth: 'a month', ask: 'Ask about this',
      /* Files */
      newest: 'Newest', files: 'Your files', inside: 'inside', added: (day) => `Added ${day}`, kit: 'Brand kit', docs: 'Documents',
      logo: 'Your logo', color: 'Brand color', font: 'Your font',
      kinds: { doc: 'Doc', pdf: 'PDF', sheet: 'Sheet', drive: 'Drive folder', link: 'Link' },
      open_: 'Open', save: 'Save', copy: 'Copy', soon: 'Soon', notReady: 'not ready yet', locked: 'Opens when the project is paid in full',
      logoSaved: 'Your logo is saved.', copied: (hex) => `${hex} copied.`, copyByHand: (hex) => `The color is ${hex}.`, fontByHand: (name) => `The font is ${name}.`, brandFiles: 'Brand files',
      drive: 'Everything in one folder', driveLine: 'Opens your Google Drive',
      /* You */
      you: 'You', call: 'Book a call', ourCall: 'Our call', callAsked: (when) => `You asked for ${when}`,
      alerts: 'Alerts', on: 'On', off: 'Off',
      prints: 'Order more prints', printKinds: [['card', 'Cards'], ['sticker', 'Stickers'], ['vinyl', 'Vinyl']], refer: 'Refer someone', review: 'Leave a review', google: 'Your Google reviews', googleLine: 'Open on Google', again: 'Show me around again',
      settings: 'Settings', settingsLine: 'Your code, this phone', signOut: 'Sign out', signingOut: 'Signing out', stillIn: "You're still signed in. Check your connection, then tap Sign out again.", who: (name) => (name ? `Signed in as ${name}` : 'Signed in'), made: 'Made by Visualize.',
      /* Alerts */
      pings: 'Pings on this phone', pingsLine: 'I ping you when I need something or your files are ready.',
      pingsIos: 'First, add this app to your Home Screen. Tap Share, then Add to Home Screen. Open it from there and turn pings on here.',
      pingsNo: "This browser can't get pings. Open the app in Safari or Chrome.",
      pingsOn: 'On. I keep it to one ping at a time.', pingsOff: 'Off. No more pings on this phone.',
      blocked: 'Your phone is blocking alerts from this app. Open its Settings, then Notifications, pick this app or your browser, and allow them. Then try again here.', noPermission: 'You did not allow pings, so nothing changed.',
      notSetUp: "Pings aren't ready on my side yet. Try again another day.", notYet: 'The app is still getting ready. Try again in a moment.', tooMany: 'That is a lot of changes for one day. Try again tomorrow.',
      tellMe: 'Tell me when', tellFailed: "I couldn't load these switches.", tellFailedLine: 'Check your connection, then try again.', tellSaved: (what) => `Saved. ${what}`, tellNot: 'That did not save, so nothing changed. Try again.',
      tell: {
        review: ['There are posts to review', 'When I send you posts to look at.'],
        today: ['A post goes up today', 'At 9 in the morning, on the days a post goes up.'],
        ideas: ['I answer one of your ideas', 'When I answer an idea you sent.'],
      },
      /* Order more prints */
      pickLine: "Pick what you need and I'll send you a payment link.", each: (price) => `${price} each`,
      less: 'One less', more: 'One more', count: (n) => `${n} picked`,
      noteLabel: 'Anything I should know?', notePlaceholder: 'A new address, a color change, a date you need it by',
      order: (total) => (total ? `Order, ${total}` : 'Order'),
      orderAsk: 'Send this order?', orderBody: (list, total) => `${list}. ${total} before any rush or extras. You pay nothing now. I'll send you a payment link.`, orderYes: 'Yes, send it', orderNo: 'Not yet',
      orderGoing: 'Sending your order', orderGoingLine: 'It goes 30 seconds after your yes. Changed your mind? Tap Undo. You can leave this page, it still goes.',
      orderUndo: (list) => `Sending your order: ${list}.`, orderUndone: 'Cancelled. Nothing was sent.', undo: 'Undo',
      orderDone: 'Got your order.', orderDoneLine: 'I send you a payment link next. Then I print it.', orderTimes: (n, what) => `${n} x ${what}`, orderMany: 'That is a few orders for one day. Message me and I will sort it out.',
      /* Refer someone */
      referTitle: 'Know someone who needs this?', referLine: "Send them your link. I'll know they came from you.",
      copyLink: 'Copy my link', share: 'Share', linkCopied: 'Copied. Send it to anyone.', linkByHand: 'Press and hold the link to copy it.', messageCopied: 'Copied. Paste it anywhere.',
      /* Leave a review */
      reviewTitle: 'How did I do?', reviewLine: 'A minute of your time, and it helps more than you know.', rating: 'Your rating',
      words: 'What would you tell a friend?', wordsHint: 'A line or two.', sendReview: 'Send my review',
      reviewDone: (first) => (first ? `Thank you, ${first}.` : 'Thank you.'), reviewDoneLine: 'That helps more than you know.',
      /* Settings */
      code: 'Your code', codeLine: 'Forgot it? Text me and I will reset it.', codeText: 'Hi Rob, I forgot my code. Can you reset it?',
      a2hs: 'Add to your Home Screen', a2hsLine: 'Opens like any other app', a2hsDone: 'It is on your Home Screen.',
      plannerPings: 'Turn them on from Alerts, under You.',
    },
    /* Portal next: All businesses, the pages Rob built, forms and asks. */
    built: {
      /* All businesses: a business's line is its project and the stage it is on. */
      bizStep: (project, stage) => `${project}: ${stage}`, bizOpen: (name) => `Open ${name}`,
      /* A page Rob built: his cards that are a screen of their own draw as one row each. */
      call: 'Our next call', icsTitle: 'Call with Rob', phoneTitle: 'Phone call with Rob', bookTitle: 'Book a call', book: 'Book a call', addCal: 'Add to calendar', join: 'Join',
      waitingOk: 'Waiting for your OK', tasks: 'Your tasks', tasksLeft: (n) => (n > 0 ? `${n} left` : 'All done'), emptyPage: "Nothing here yet. I'll put things here as they come.",
      posts: 'Your posts', postsWait: (n) => (n === 1 ? '1 post needs your yes' : `${n} posts need your yes`), postsOut: (n) => `${n} going out this week`,
      concepts: 'Your concepts', showcase: 'Your page on my site', showcaseLine: 'On visualizestudio.org', theirReviews: 'Your Google reviews', theirReviewsLine: 'Opens Google',
      review: 'How did I do?', reviewLine: 'Leave a review', alerts: 'Alerts', alertsLine: 'What I ping you about', prints: 'Order prints', printsLine: 'More of what I printed for you', refer: 'Refer a friend', referLine: 'Your link to share',
      /* A form on the page: one row until it opens. */
      close: 'Close', go: 'Continue', sent: 'Sent. I have your answers.', addAnother: 'Send another', look: 'Look over', collectedN: (n) => `${n} collected`, goneLine: 'Message me if you think it should be.',
      missingHere: 'needs an answer', full: 'That is twenty, the most one form takes. Send these and I will open another.', ready: (n, change) => `${n} ${change ? 'changes' : 'answers'} ready.`,
      uploading: (pct) => `Uploading ${pct}%`, uploadingOf: (i, n, pct) => `Uploading ${i} of ${n}, ${pct}%`,
      /* An ask on its own screen, and the last screen of a form. */
      barLabel: 'Send or finish later', askSentLine: 'I have your answer.', thanks: (first) => (first ? `Sent. Thank you, ${first}.` : 'Sent. Thank you.'), thanksLine: 'I have what I need.',
      /* Rob's words in the builder: a form block's switch and the quiet note over a long tab. */
      builder: {
        startOpen: 'Start open', startOpenOn: 'The questions show right away on their page.', startOpenOff: 'They see one row with how far they are. A tap opens it.',
        many: 'Clients find things faster with 6 or fewer.',
      },
    },
    /* Inline forms job: a form drawn and answered right on her portal page (src/clientapp/forms/InlineForm.jsx). */
    inlineForm: {
      answered: (a, t) => `${a} of ${t} answered`,
      section: (a, t) => `${a} of ${t}`,
      firstSection: 'To start',
      openFull: 'Open full screen',
      addYours: 'Add yours',
      sentDone: 'Sent. I have your answers. Message me if you want to change one.',
      failed: 'I could not load this form.',
      failedLine: 'Check your connection and try again.',
      loading: 'Loading the form',
    },
    asks: {
      pill: 'Rob needs',
      answerLabel: 'Your answer',
      send: 'Send to Rob',
      thanks: 'Thank you. I have it.',
      doneForNow: 'Done for now',
      doneSaved: 'Saved. Finish it any time from Home.',
      doneSavedMore: 'Saved. Finish it any time from Your answers.',
      doneKept: 'Not saved yet. I kept your answers on this phone and will try again.',
      doneUnsent: 'Not sent yet. I kept your changes on this phone. Open this again to send them.',
      uploading: 'Your photos are still going up. They need to finish first.',
      sendChanges: 'Send changes',
      sentLine: 'You sent this already. Change anything, then tap Send changes.',
      lookOver: 'Look over your answers',
      answered: (a, t) => `${a} of ${t} answered`,
    },
    tasks: {
      rowLine: (left, total) => (total ? (left ? `${left} left` : 'All done') : 'Nothing on your list yet'),
      mine: 'Your list',
      left: (n) => `${n} left`,
      mineEmpty: 'Nothing on your list.',
      youAdded: 'You added this',
      states: { next: 'Up next', progress: 'In progress', done: 'Done' },
      add: 'Add a task',
      emptyTitle: 'No tasks yet',
      emptyLine: 'Add anything you need to do, or anything you need from me.',
      failed: 'I could not load your tasks.',
      failedLine: 'Check your connection and try again.',
      sheetTitle: 'Add a task',
      what: 'What needs doing?',
      who: "Who's doing it?",
      me: 'Me',
      rob: 'Rob',
      help: 'Rob sees the ones for him on his list.',
      addTask: 'Add task',
      added: 'Added.',
      badTitle: 'Give it a name, up to 120 characters.',
    },
    progress: {
      now: (label) => `Now: ${label}`,
      stages: 'The stages',
      state: { done: 'Done', now: 'You are here', next: 'Up next' },
      on: (date) => `On ${date}`,
    },
    side: {
      close: 'Close the menu', open: 'Open the menu',
      bizWaiting: (name, n) => `${name}, ${n} waiting`,
      message: 'Message Rob', you: 'You',
      /* The side menu of portal revamp 2: the pages, Needs you per business, the newest line From Rob. */
      places: 'Pages', needsYou: 'Needs you', alerts: 'Alerts', menu: 'Your app',
      /* Posts in the menu (portal next): how many wait for a yes, said whole. */
      postsWaiting: (n) => `Posts, ${n} need${n === 1 ? 's' : ''} your yes`,
    },
    /* The frame around every page (portal next, docs/portal-approved/SPEC.md sections 2, 5 and 10): Back with its word on a
       computer, and what a screen says when the one thing it was opened for is not there any more. */
    screens: {
      back: 'Back',
      gone: "There's nothing waiting here. Anything I need from you is on Home.",
      noCall: 'No call booked right now.',
      noAlerts: 'There are no alerts to set up right now.',
      noPrints: 'Nothing to order again right now.',
      noRefer: "There's no link to share right now.",
      noReview: 'Nothing to review right now. If you already sent one, thank you.',
    },
    /* The business switcher (portal revamp 2): one button at the top left on a computer, the top bar's left on a phone. */
    switcher: {
      all: 'All businesses', sheetTitle: 'Your businesses', menu: 'Switch business',
      waiting: (name, n) => `${name}, ${n} waiting`,
    },
    reviewAsk: {
      live: 'Your site is live', done: 'Your project is done', ask: 'How did I do?',
      star: (n) => `${n} star${n === 1 ? '' : 's'}`,
      words: 'In your words', count: (n, max) => `${n} of ${max}.`,
      consent: 'Rob can share this on visualizestudio.org',
      send: 'Send review',
      pickStar: 'Tap a star first.', more: 'Say a little more, a line or two.',
      sentToast: 'Thank you. That means a lot.', already: 'That one is already in. Thank you.', failed: 'That did not go through. Try again.',
      thanks: 'Thank you. I read every one.',
      googleLine: 'Would you put the same words on Google? It helps people find me.',
      google: 'Paste it on Google',
      copied: 'Copied. Paste it into the review on Google.', notCopied: 'Opening Google. Type your words in there.',
    },
    portal: {
      projectEmpty: 'No project on the go',
      filesEmpty: 'No files yet',
      failed: 'That did not load', failedLine: 'Check the connection and try again.',
      expired: 'This link expired.', expiredLine: "Message me and I'll send you a new one.",
      hidden: "This one isn't showing right now.", hiddenLine: 'Everything else is on Home.',
      offline: "You're offline, showing what I had.",
      paidThanks: 'Paid, thank you.',
      postsLine: (n) => (n === 1 ? '1 post needs your yes.' : `${n} posts need your yes.`),
      oneMessage: 'Put every change in this one message.',
      requested: (when) => `You asked for ${when}. I'll confirm it and Google emails you the invite.`,
      zelleNote: (short, kind) => `Put "${short} ${kind}" in the note so I can match it.`, copyAmount: 'Copy amount',
      anotherTime: 'Need another time? Message me', anotherTimeText: 'Could we find another time for our call? ',
      roundExplain: 'A round is one batch of changes, sent together.',
      locked: (more) => `${more ? 'The rest of your files open' : 'Your files open'} when the project is paid in full`,
      askAbout: (plan) => `Hi Rob, I would like to hear more about ${plan}.`,
      preview: 'Preview as the client. Nothing here changes anything.',
      /* The portal builder: the Main portal, a business portal, its blocks and the pay sheet. */
      caughtUp: "You're all caught up.",
      needsYou: 'Needs you', businesses: 'Your businesses',
      working: 'What I am working on', projects: 'Your projects',
      payCard: 'Pay with card or Apple Pay', payOther: 'For Zelle, Cash App or Venmo, I mark it paid as soon as it lands.',
      tickedUndo: (t) => `Done: ${t}.`, untickedUndo: (t) => `Not done: ${t}.`,
      formView: 'View what you sent',
      /* Collected and Let your team add some (portal fixes, M4): a collect form's answers and its share link, on her form block. */
      collected: 'Collected', fromTeam: (n) => `${n} from your team`, fromYou: 'from you', fromWho: (who) => `from ${who}`,
      collectedNone: 'Nothing yet. Add the first one yourself, or let your team add some.',
      shareTitle: 'Let your team add some', shareOn: 'Team link on', shareLine: 'Anyone with the link and the PIN can add one. They never see the others.',
      shareLink: 'Team link', sharePin: 'PIN', copyOnly: 'Copy', linkCopied: 'Link copied.', pinShow: 'Show', pinHide: 'Hide', pinHidden: 'Hidden',
      textTeam: 'Text it to my team', copyBoth: 'Copy link and PIN', newPin: 'New PIN', copied: 'Link and PIN copied.',
      newPinLine: 'A new PIN stops the old one right away. Your own code never changes.', newPinDone: 'New PIN ready. Send it to your team.',
      newPinAsk: 'Make a new PIN?', newPinBody: 'Anyone using the old one is stopped right away. Your own code never changes.',
      shareOff: 'Team link off.', shareOnDone: 'Team link on.', shareMsg: (biz, title, link, pin) => `${title} for ${biz}: ${link} PIN ${pin}`, shareMsgOpen: (biz, title, link) => `${title} for ${biz}: ${link}`, copyLink: 'Copy the link',
      stepOf: (n, m) => `Step ${n} of ${m}`, stepsAria: (n, m, label) => `Step ${n} of ${m}: ${label}`,
      fileAsk: 'I have a file for you: ',
      /* The dashboard Home (portal revamp 2): the hero's count, the cards' words, urgency in words. */
      needsCount: (n) => (n === 1 ? 'thing needs you' : 'things need you'),
      pastDue: 'Past due', dueOn: (date) => `Due ${date}`,
      joinWith: (what) => `Join with ${what}`, askTime: 'Ask for a time',
      openProject: 'Open Project',
      paidOf: (total) => (total ? `paid of ${total}` : 'paid'),
      bizNeeds: (n) => (n > 0 ? `${n} thing${n === 1 ? '' : 's'} for you` : 'All caught up'),
    },
    /* Rob's read only preview on the admin host (this line speaks to Rob). */
    preview: { note: 'Preview as the client. Nothing here changes anything.', signIn: 'Sign in to the CRM to see the preview.',
      /* Preview exact job: the frame page's bar (Rob's words) and the toast a write control shows in the preview. */
      device: 'Device', devices: { phone: 'Phone 390', tablet: 'Tablet 768', computer: 'Computer 1440' }, portal: 'Portal', mainPortal: 'Main', tab: 'Tab', reload: 'Reload',
      play: 'Welcome', playPick: 'Play one', plays: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', first: 'First time' },
      build: 'Build', readAt: (t) => `Read at ${t}`, shownAt: (n) => `Shown at ${n}%`, frameTitle: (n) => `${n}'s app as they see it`, frameLabel: 'Preview', stuck: 'The preview could not load.', openTab: 'Open it in a new tab',
      toast: (first, verb) => `Preview: ${first || 'They'} would ${verb} here. Nothing was sent or saved.`,
      verbs: { pay: 'pay', send: 'send this', book: 'book this time', task: 'add this task', tick: 'tick this task', signOut: 'sign out', change: 'change this' } },
    /* The CRM's line about a client's code, on their portal section (Rob's words). */
    crm: {
      set: (when) => `Code: set ${when}`, notSet: 'Code: not set yet', locked: 'Locked, 10 wrong tries', soft: (m) => `Locked for ${m} more ${m === 1 ? 'minute' : 'minutes'} after 5 wrong tries`,
      reset: 'Reset code', confirmTitle: 'Reset their code?', confirmBody: 'They are signed out on every phone. They set a new code from the link you send them.', confirm: 'Reset code', done: 'Code reset. Send them the link to set a new one.', failed: 'That did not reset. Try again.',
      heading: 'Their code', line: 'They set it themselves from the link and sign in with it. You never see it.',
      /* The form's Send sheet (forms link fix): no code yet, so the link is the setup link that opens the form after. */
      formSetup: (first) => `${first || 'They'} ${first ? 'has' : 'have'} not set a code yet, so this link sets it first, then opens the form.`,
      formNoApp: (first) => `${first || 'They'} ${first ? 'has' : 'have'} no app link yet, so this form cannot open. Open Portal on the record and tap Generate link first.`,
      /* The walkthrough's line on the record's Portal card (PortalTour.jsx): tourLine's words, always said to be the walkthrough's. */
      tour: (line) => (/^Walkthrough/.test(line) ? line : `Walkthrough: ${line.charAt(0).toLowerCase()}${line.slice(1)}`),
      tourAgain: 'Show it again', tourTitle: 'Show the walkthrough again?', tourBody: 'They see it the next time they open the app, from the first step.', tourDone: 'Done. They see it the next time they open the app.', tourFailed: 'That did not save. Try again.',
    },
    loading: 'Opening your panel',
    signIn: {
      title: 'Welcome back', lead: 'Your phone or email and your four digit code.', leadKnown: 'Type your four digit code.',
      who: 'Phone or email', whoHint: 'The one I have for you.', code: 'Your code', submit: 'Sign in', notYou: 'Use a different phone or email',
      remembered: (who) => `Signing in as ${who}`,
      noMatch: 'That did not match. Check the phone or email and the code.', locked: (m) => `Too many tries. Give it ${m} ${m === 1 ? 'minute' : 'minutes'} and try again.`,
      hardLocked: 'That code is locked after too many tries. Text me and I will reset it.', busy: 'That is a lot of tries. Give it an hour.',
      forgot: "Forgot it? Text me and I'll reset it.", forgotText: "Hi Rob, I forgot my code for the panel. Can you reset it?",
    },
    set: {
      title: 'Set your code', lead: 'Pick four digits you will remember. This is how you get in.', first: 'Your code',
      titleAgain: 'Type it again', leadAgain: 'The same four digits, one more time.', again: 'Your code again',
      next: 'Next', save: 'Save my code', back: 'Start again', weak: 'That one is easy to guess. Pick another.', mismatch: 'Those did not match. Start again.', shape: 'Four digits, numbers only.',
    },
    expired: { title: 'This link expired.', lead: "Message me and I'll send you a new one." },
    /* A form link (forms link fix): closed is the client's own form Rob closed (the door's 409); elsewhere is a form this account cannot
       open (the 404, the same for another client's form, a draft and an id that does not exist, so nothing leaks). */
    form: {
      closed: { title: 'This form is closed.', lead: 'It may be answered already. Anything else I need shows on Home.', home: 'Back to Home' },
      elsewhere: { title: 'This form is not on this account.', lead: 'It may be for someone else. If it is yours, sign in with your own phone or email, or message me and I will send it again.', home: 'Back to Home', signOut: 'Not you? Sign out', signingOut: 'Signing out' },
    },
    /* A form shared by link (portal fixes, M4): the page a client's team opens at /f/:token, no session. It speaks to someone
       outside the account, so it names whoever shared it and never says "you" about the account. */
    share: {
      notOpen: "This link isn't open", notOpenLine: 'Ask whoever sent it for a new link.',
      full: 'This form is full.', fullLine: 'Thank you. It has all the answers it can take.',
      shared: (who) => `${who || 'Someone'} shared this with you.`,
      /* Portal UX fixes: who is collecting what, and how long it takes, above the PIN; who to ask under it. */
      collecting: (who, biz, what, mins) => `${who && biz ? `${who} at ${biz}` : who || biz || 'Someone'} is collecting ${what}.${mins ? ` It takes about ${mins} minute${mins === 1 ? '' : 's'}.` : ''}`,
      pinFrom: (who) => `Enter the PIN ${who || 'they'} sent you.`, noPin: (who) => `No PIN? Ask ${who || 'whoever sent the link'} for it.`,
      pinLabel: 'PIN, four digits', pinWrong: (left) => `That PIN didn't match. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
      pinLocked: (m) => `Too many tries. Try again in ${m} minutes.`, checking: 'Checking',
      yourName: 'Your name', yourNameHint: 'So they know who it came from.',
      send: (who) => `Send to ${who || 'them'}`, sending: 'Sending',
      sent: 'Sent. Thank you.', sentLine: (who) => `${who || 'They'} will see it in their app.`, another: 'Add another', done: "I'm done",
      doneLine: 'You can close this page now.', draftKept: 'Your answers stay on this device until you send them.',
      failed: 'That did not load.', failedLine: 'Check your signal and try again.', sendFailed: 'That did not send. Try again.',
      expiredPin: 'That took a while, so the PIN needs entering again.',
    },
    failed: { title: 'That did not load.', lead: 'Check your signal and try again. Nothing was changed.', retry: 'Try again' },
    offline: 'No connection. Check your signal and try again.',
    server: 'Something went wrong on my side. Try again in a minute.',
    home: { ios: 'Tap Share, then Add to Home Screen. Open it from the new icon and sign in once with your code.', other: "Open your browser's menu, the three dots or lines at the edge of the screen, and tap Add to Home Screen. Open it from the new icon and sign in once with your code." },
    settings: {
      title: 'Settings', back: 'Back', who: (name) => (name ? `Signed in as ${name}` : 'Signed in'), made: 'Made by Visualize.',
      pings: 'Pings', pingsIos: 'Add me to your Home Screen to get pings.', pingsOff: 'This browser cannot get pings. Open me in Safari or Chrome.',
      pingsLine: 'Turn them on from Alerts, under You.',
      code: 'Your code', codeLine: 'Forgot it? Text me and I will reset it. You set a new one from the link I send.',
      signOut: 'Sign out', signingOut: 'Signing out', link: 'Settings',
    },
    /* The walkthrough and its practice (portal next, SPEC section 9; src/clientapp/tour/). say holds one step's lines: what to do, in at
     * most two lines, and why once they have done it, word for word the approved design's (docs/portal-approved/code/logic.js, CO). */
    tour: {
      title: 'Complete these steps', line: 'Takes about 3 minutes. Everything you do here is practice.',
      steps: { code: 'Set your code', switch: 'Switch between businesses', needs: 'See what needs you', task: 'Add a task and tick it', approve: 'Approve a post', idea: 'Suggest an idea', find: 'Find payments and files', message: 'Message me' },
      count: (n, of) => `${n} of ${of}`, step: (n, of) => `Step ${n} of ${of}`, done: 'Done',
      start: 'Start', again: 'Continue', next: 'Next step', finish: 'Finish', leave: 'Leave the walkthrough for now', bar: 'The walkthrough',
      say: {
        switch: { go: 'Tap the name at the top left, then pick a business.', why: 'Each business has its own pages. All businesses shows everything together.' },
        needs: { go: 'Anything I need from you shows up here. Open the practice one.', item: 'This is what one looks like. Read it, then tap Got it.', why: 'Anything I need from you shows up here first.' },
        task: { go: 'Add a task for yourself. Try: Send Rob my logo.', tick: 'Now tick it off.', why: "Your list is at the end of Needs you. Pick Rob and it goes to me." },
        approve: { go: 'I made this for you. Look it over, then tap Approve.', next: 'That is all it takes. Now the next one.', ask: "Pretend this one isn't right. Tap Ask for a change.", why: 'Nothing goes out without your yes, and I redo what you want changed.' },
        idea: { go: 'Got an idea for a post? Tap Suggest an idea and type anything.', why: "That's how you ask for a post. I answer it right here." },
        find: { go: (files) => `This is where you pay. Now open ${files}.`, why: 'Finished files land here, and they are yours to keep.', both: 'You pay here, and your finished files are on this page too.', pay: 'This is where you pay.', none: "When there's something to pay, it's the first thing on Home." },
        message: { go: 'Tap the round red button and write me anything.', wide: 'Tap Message Rob and write me anything.', why: "That's the fastest way to reach me." },
      },
      tag: 'Practice', wontSend: "Practice, this won't be sent.",
      item: { title: 'A practice item from me', line: 'Open it to see how these work', open: 'Open it' },
      page: { title: 'Practice', heading: 'A practice item', line: 'When I need something from you, it opens like this: what I need, and why. One button does it.', got: 'Got it' },
      taskHint: 'Send Rob my logo', taskFor: 'For Rob',
      post: { kind: 'Practice post', picture: 'A practice picture', caption: 'A practice caption.', one: 'Is this one good to go?', two: 'Pretend something is off here.', approved: 'A real one would be set to go out', noSave: 'This one is practice, so there is nothing to save.' },
      end: { bar: 'All done', now: 'Things you can do now', title: "You're all set.", line: "That's everything. Two things you can do now, or later from You, the circle at the top.", one: "That's everything. Here is one thing you can do now, or later from You, the circle at the top.", none: "That's everything.", alerts: 'Turn on alerts', on: 'On', off: 'Off', done: 'Done' },
      skip: { open: 'Skip the walkthrough', title: 'Skip the walkthrough?', line: "You won't see this again. You can always message me.", yes: 'Skip it', no: 'Keep it', failed: 'That did not go through, so the walkthrough is still here. Try again.' },
      replayFailed: 'That did not open. Check your signal and try again.',
    },
  },
};
