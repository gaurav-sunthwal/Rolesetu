"""Writes the month of short reels (Nov 26 - Dec 22, 3 a day) as reel.json files.

27 topics, each a pain and ONE feature from brand/facts.md, with 3 hooks each. Reels go
out hook-round by hook-round (every topic's first hook, then every second, then every
third), so the same topic comes back only about 9 days later.

Each line's `voice` (Devanagari + English words) and `caption` (Roman Hinglish) must have
the same number of words; `check_month.py` verifies that before rendering.

Run from marketing/: `python3 reels/month/make_month.py`.
"""

import json
import shutil
from pathlib import Path

HERE = Path(__file__).parent
COUNT = 80

SKILLS = ["React:strong", "TypeScript:strong", "Next.js:partial", "Testing:partial",
          "Docker:missing", "AWS:missing"]
FORM = ["1 CLICK", "Full name:Aarav Kumar", "Email:aarav.k@gmail.com", "Phone:+91 98765 43210",
        "Current company:Brightloop", "Experience:2 years", "Notice period:30 days",
        "Expected CTC:12 LPA", "Relocate?:Yes"]
ANSWER = ["Why do you want to join Nimbus Labs?",
          "I've spent 2 years building React dashboards at Brightloop. Your frontend role is the same work at a bigger scale, and my Next.js side project shows I ship fast.",
          "2 years", "React", "Brightloop", "Next.js"]
FRESH = ["Posted in the last 7 days", "Backend Engineer|Today|fresh", "Data Analyst|26 days ago|old",
         "DevOps Engineer L2|2 days ago|fresh", "Java Developer|2 months ago|old",
         "Software Engineer II|5 days ago|fresh", "QA Engineer|19 days ago|old"]
MATCHES = ["Best match first", "All cities, Bengaluru 18, Chennai 16, Hyderabad 10",
           "Orbit Pay|Posted today|67|DevOps Engineer L2|Hyderabad|fit|CI/CD, Docker|Jira|Jira +33",
           "Kite Health|Posted 5 days ago|59|Software Engineer|Bengaluru|stretch|SQL, PostgreSQL|Power BI|Bash +8"]
JOB = ["Frontend Engineer", "Nimbus Labs · Bengaluru · Hybrid", "62"]
JOB_SHORT = ["Frontend Engineer", "Nimbus Labs · Bengaluru · Hybrid", "48"]
SOURCES = ["Every morning", "Workday", "Greenhouse", "Lever", "Ashby", "Company sites"]
APPLY = ["careers.orbitpay.com/jobs/1842", "Orbit Pay · Careers", "DevOps Engineer L2",
         "Hyderabad · Posted today", "Straight from the company"]
TRACK = ["Nimbus Labs", "Interview invite: Frontend Engineer"]
RESUME = ["Same fonts. Same layout."]

# (slug, scene, scene text, (product voice, caption), (payoff voice, caption),
#  [(hook title, hook voice, hook caption) x3], caption line, YouTube line)
TOPICS = [
    ("autofill", "oneclick", FORM,
     ("Rolesetu: एक click, पूरा form भर गया.", "Rolesetu: ek click, poora form bhar gaya."),
     ("Typing कम, apply ज़्यादा.", "Typing kam, apply zyada."),
     [("Same form, 40th time 😩", "वही form, चालीसवीं बार?", "Wahi form, 40th baar?"),
      ("Naam, email, phone… phir se? 😤", "नाम, email, phone... फिर से?", "Naam, email, phone... phir se?"),
      ("Typing typing typing 🫠", "Typing, typing, typing... कब तक?", "Typing, typing, typing... kab tak?")],
     "Rolesetu tumhare resume profile se job form ek click mein bhar deta hai.",
     "Rolesetu ka Chrome extension tumhare resume profile se application form ek click mein bhar deta hai."),
    ("saved-answers", "oneclick", FORM,
     ("Saved answers, हर form में खुद भर जाते हैं.", "Saved answers, har form mein khud bhar jaate hain."),
     ("एक बार लिखो, हमेशा के लिए.", "Ek baar likho, hamesha ke liye."),
     [("Notice period kitna hai? 🙄", "Notice period कितना है? फिर से?", "Notice period kitna hai? Phir se?"),
      ("Expected CTC? Har form mein 😩", "Expected CTC? हर form में?", "Expected CTC? Har form mein?"),
      ("Relocate karoge? Haan bhai haan 😤", "Relocate करोगे? हाँ भाई, हाँ.", "Relocate karoge? Haan bhai, haan.")],
     "Notice period, CTC, relocation: ek baar answer save karo, har form mein khud bhar jaata hai.",
     "Notice period, salary, relocation jaise answers ek baar save karo; Rolesetu ka autofill har form mein bhar deta hai."),
    ("ai-answer", "aiwrite", ANSWER,
     ("Write with AI: answer तुम्हारे असली resume से.", "Write with AI: answer tumhare asli resume se."),
     ("कुछ भी made up नहीं.", "Kuch bhi made up nahi."),
     [("\"Why should we hire you?\" 😶", "Why should we hire you... अब क्या लिखूँ?", "'Why should we hire you'... ab kya likhun?"),
      ("\"Tell us about yourself\" 🫠", "Tell us about yourself, दो सौ words में.", "'Tell us about yourself', do sau words mein."),
      ("\"Why this company?\" 😭", "Why this company? फिर से सोचो.", "'Why this company?' Phir se socho.")],
     "Write with AI: form ke sawaal ka answer sirf tumhare resume aur profile ke facts se. Tum padho, edit karo.",
     "Rolesetu ka Write with AI job form ke sawaalon ka answer sirf tumhare profile ke facts se likhta hai."),
    ("skill-check", "panel", SKILLS,
     ("Rolesetu हर skill check करता है: strong, partial, missing.", "Rolesetu har skill check karta hai: strong, partial, missing."),
     ("अब blind apply नहीं.", "Ab blind apply nahi."),
     [("Reject… bina reason ke 💀", "Reject, और reason भी नहीं?", "Reject, aur reason bhi nahi?"),
      ("50 applications, 0 calls 😶", "पचास applications, zero calls.", "50 applications, zero calls."),
      ("Kya kami hai mere resume mein? 🤔", "मेरे resume में कमी क्या है?", "Mere resume mein kami kya hai?")],
     "Har job ki har skill: strong, partial ya missing, tumhare resume ke saath. Apply se pehle.",
     "Rolesetu har job pe match score dikhata hai, aur har skill strong, partial ya missing."),
    ("honest-score", "jobpage", JOB,
     ("Score out of hundred, हिसाब से, AI guess से नहीं.", "Score out of 100, hisaab se, AI guess se nahi."),
     ("Score जो check कर सको.", "Score jo check kar sako."),
     [("AI ne bola 95% match? 🤡", "AI ने बोला, पंचानवे percent match?", "AI ne bola, 95 percent match?"),
      ("Fake ATS score 🙃", "Fake ATS score से बचो.", "Fake ATS score se bacho."),
      ("Score kahan se aaya? 🤔", "ये score आया कहाँ से?", "Ye score aaya kahan se?")],
     "Rolesetu ka score arithmetic hai, AI ka guess nahi: required skill 2 points, nice-to-have 1, partial aadha.",
     "Rolesetu ka match score arithmetic se banta hai, AI guess se nahi, aur har skill ke saath dikhta hai."),
    ("experience", "jobpage", JOB_SHORT,
     ("Rolesetu पहले ही बता देता है कि कितना कम है.", "Rolesetu pehle hi bata deta hai ki kitna kam hai."),
     ("Time बचाओ, सही job चुनो.", "Time bachao, sahi job chuno."),
     [("Entry level… 3 years experience 🤡", "Entry level, तीन साल experience?", "Entry level, 3 saal experience?"),
      ("Experience kitna chahiye?? 😩", "कितना experience चाहिए, भाई?", "Kitna experience chahiye, bhai?"),
      ("Apply karun ya nahi? 🤔", "Apply करूँ या नहीं?", "Apply karun ya nahi?")],
     "Job zyada saal ka experience maange to Rolesetu batata hai kitna kam hai, apply se pehle.",
     "Agar job tumhare resume se zyada experience maangti hai, Rolesetu ka score cap hota hai aur batata hai kitna kam hai."),
    ("badge", "jobpage", JOB,
     ("LinkedIn, Naukri, Indeed: Apply के पास ही match score.", "LinkedIn, Naukri, Indeed: Apply ke paas hi match score."),
     ("Apply से पहले पता.", "Apply se pehle pata."),
     [("LinkedIn pe blind apply? 🙈", "LinkedIn पे blind apply?", "LinkedIn pe blind apply?"),
      ("Naukri pe 100 jobs, kaunsi fit? 🤔", "Naukri पे सौ jobs, कौन सी fit?", "Naukri pe 100 jobs, kaun si fit?"),
      ("Easy Apply, easy reject 💀", "Easy Apply, easy reject.", "Easy Apply, easy reject.")],
     "Chrome extension LinkedIn, Naukri aur Indeed pe Apply button ke paas tumhara match score dikhata hai.",
     "Rolesetu ka Chrome extension LinkedIn, Naukri, Indeed aur company career pages pe Apply ke paas match score dikhata hai."),
    ("keywords", "resume", RESUME,
     ("Missing keywords दिखते हैं; जो सच है, वही add करो.", "Missing keywords dikhte hain; jo sach hai, wahi add karo."),
     ("Same fonts, same layout.", "Same fonts, same layout."),
     [("Resume mein keyword hi nahi 🫠", "Resume में keyword ही नहीं?", "Resume mein keyword hi nahi?"),
      ("Postgres ya PostgreSQL? 🤔", "Postgres या PostgreSQL?", "Postgres ya PostgreSQL?"),
      ("JS likha, job ne JavaScript maanga 🙃", "JS लिखा, job ने JavaScript माँगा.", "JS likha, job ne JavaScript maanga.")],
     "Rolesetu dikhata hai job ke kaunse keywords tumhare resume mein nahi hain. Jo sach hai, tick karo.",
     "Rolesetu job ke keywords tumhare resume se milata hai; tum jo sahi hai wo tick karte ho."),
    ("own-pdf", "resume", RESUME,
     ("Rolesetu तुम्हारी अपनी PDF बदलता है, same fonts.", "Rolesetu tumhari apni PDF badalta hai, same fonts."),
     ("Layout वही रहेगा.", "Layout wahi rahega."),
     [("Template wala resume? 😬", "फिर से template वाला resume?", "Phir se template wala resume?"),
      ("Canva mein 2 ghante 😩", "Canva में दो घंटे, एक skill के लिए?", "Canva mein 2 ghante, ek skill ke liye?"),
      ("Resume edit = format kharab 💀", "Resume edit किया, format खराब.", "Resume edit kiya, format kharab.")],
     "Rolesetu tumhari apni PDF mein hi badlav karta hai: same fonts, same layout. Template se kuch nahi banta.",
     "Rolesetu tumhari apni resume PDF ko same fonts aur layout mein edit karta hai."),
    ("no-fake-skills", "resume", RESUME,
     ("Rolesetu खुद से कोई skill नहीं जोड़ता. तुम चुनो.", "Rolesetu khud se koi skill nahi jodta. Tum chuno."),
     ("सिर्फ़ सच.", "Sirf sach."),
     [("AI ne fake skills daal diye 🤡", "AI ने fake skills डाल दिए?", "AI ne fake skills daal diye?"),
      ("Interview mein pakde gaye 😬", "Interview में पकड़े गए?", "Interview mein pakde gaye?"),
      ("Jhooth wala resume? 🙅", "Resume में झूठ? नहीं भाई.", "Resume mein jhooth? Nahi bhai.")],
     "Rolesetu khud se koi skill add nahi karta, aur job titles, companies ya dates kabhi nahi badalta.",
     "Rolesetu kabhi khud se skill add nahi karta; tum chunte ho ki kya sach hai."),
    ("assistant", "resume", RESUME,
     ("बोलो: Docker add करो. हो गया.", "Bolo: Docker add karo. Ho gaya."),
     ("Plain words में.", "Plain words mein."),
     [("Resume edit karna = headache 🤕", "Resume edit करना, सिर दर्द.", "Resume edit karna, sir dard."),
      ("Word file phir se khulegi? 😩", "Word file फिर से खोलूँ?", "Word file phir se kholun?"),
      ("Ek skill add karne mein 1 ghanta? 🫠", "एक skill add करने में घंटा?", "Ek skill add karne mein ghanta?")],
     "Resume assistant ko plain words mein bolo. Wo sirf tumhare resume aur profile se kaam karta hai.",
     "Rolesetu ke resume assistant ko plain words mein bolo; wo sirf tumhare resume aur profile ki baatein use karta hai."),
    ("tracker", "tracker", TRACK,
     ("Apply दबाओ, job tracker में save.", "Apply dabao, job tracker mein save."),
     ("सब एक जगह.", "Sab ek jagah."),
     [("Kahan kahan apply kiya tha? 🤯", "कहाँ कहाँ apply किया था?", "Kahan kahan apply kiya tha?"),
      ("Excel sheet of applications 😵", "Applications की Excel sheet?", "Applications ki Excel sheet?"),
      ("HR ne call kiya, kaunsi company? 😅", "HR का call, कौन सी company?", "HR ka call, kaun si company?")],
     "Apply dabate hi job tracker mein save: saved, applied, interview, offer. Match score ke saath.",
     "Rolesetu mein Apply dabate hi job tracker mein save hoti hai, uske match score ke saath."),
    ("gmail", "tracker", TRACK,
     ("Gmail reply आते ही, tracker खुद update.", "Gmail reply aate hi, tracker khud update."),
     ("Gmail read only, बस.", "Gmail read only, bas."),
     [("Inbox mein job mails ka dher 😵", "Inbox में job mails का ढेर?", "Inbox mein job mails ka dher?"),
      ("Interview invite miss ho gaya 😭", "Interview invite miss हो गया?", "Interview invite miss ho gaya?"),
      ("Status: pata nahi 🤷", "Application का status? पता नहीं.", "Application ka status? Pata nahi.")],
     "Gmail read-only: job emails pehchaan ke tracker khud update. Sirf sender, subject aur date save hote hain.",
     "Rolesetu Gmail se job emails pehchanta hai (read-only) aur tracker ka status khud update karta hai."),
    ("rejection-pattern", "panel", SKILLS,
     ("Rejected jobs में कौन सी skill बार बार missing, Rolesetu बताता है.", "Rejected jobs mein kaun si skill baar baar missing, Rolesetu batata hai."),
     ("अब वही सीखो.", "Ab wahi seekho."),
     [("Har baar same reason se reject? 🤔", "हर बार reject, एक ही वजह?", "Har baar reject, ek hi wajah?"),
      ("Pattern dikh raha hai? 👀", "Rejections में pattern है.", "Rejections mein pattern hai."),
      ("10 rejections ke baad 😶", "दस rejections के बाद...", "10 rejections ke baad...")],
     "Rolesetu dekhta hai tumhari rejected jobs ne kya maanga jo profile mein nahi tha, aur batata hai kaunsi skill baar baar missing hai.",
     "Rolesetu rejected jobs dekh ke batata hai kaunsi skills baar baar missing aa rahi hain."),
    ("fresh-jobs", "fresh", FRESH,
     ("Rolesetu पे सिर्फ़ पिछले सात दिन की jobs.", "Rolesetu pe sirf pichhle 7 din ki jobs."),
     ("Fresh jobs, सही jobs.", "Fresh jobs, sahi jobs."),
     [("Ye job abhi bhi open hai? 🤔", "ये job अभी भी open है?", "Ye job abhi bhi open hai?"),
      ("1000+ applicants already 😩", "पहले से हज़ार applicants?", "Pehle se 1000 applicants?"),
      ("Reposted job ka chakkar 🙃", "फिर से reposted job?", "Phir se reposted job?")],
     "Fresh jobs: India mein pichhle 7 din mein post hui jobs, har subah update.",
     "Rolesetu par India ki sirf pichhle 7 din ki jobs, har subah companies ki apni sites se."),
    ("career-sites", "sources", SOURCES,
     ("हर सुबह, companies की अपनी careers sites से.", "Har subah, companies ki apni careers sites se."),
     ("Direct company से.", "Direct company se."),
     [("Fake job posting? 🚩", "ये job सच में है?", "Ye job sach mein hai?"),
      ("Job portal pe purani jobs 🙃", "Job portal पे पुरानी jobs?", "Job portal pe purani jobs?"),
      ("Company ki site pe direct? 🤔", "Company की site, direct?", "Company ki site, direct?")],
     "Rolesetu har subah companies ki apni careers sites padhta hai: Workday, Greenhouse, Lever, Ashby aur aur bhi.",
     "Rolesetu har subah Workday, Greenhouse, Lever, Ashby jaisi company career sites se jobs padhta hai."),
    ("fit-jobs", "matches", MATCHES,
     ("सिर्फ़ तुम्हारे experience वाली jobs, best match पहले.", "Sirf tumhare experience wali jobs, best match pehle."),
     ("Best match पहले.", "Best match pehle."),
     [("Senior roles hi dikhte hain 😩", "हर जगह senior roles?", "Har jagah senior roles?"),
      ("Scroll scroll scroll 😵", "Scroll, scroll, scroll... कुछ fit नहीं.", "Scroll, scroll, scroll... kuch fit nahi."),
      ("Fresher hoon, kya apply karun? 🤔", "Fresher हूँ, क्या apply करूँ?", "Fresher hoon, kya apply karun?")],
     "Sirf wo jobs jo tumhare experience mein fit hon; stretch job pe saaf likha hota hai. Best match pehle.",
     "Rolesetu sirf wo jobs dikhata hai jo tumhare experience mein fit hon, best match pehle."),
    ("biggest-boost", "matches", MATCHES,
     ("Rolesetu बताता है: biggest boost वाली skill.", "Rolesetu batata hai: biggest boost wali skill."),
     ("सीधा वही सीखो.", "Seedha wahi seekho."),
     [("Docker seekhun ya AWS? 🤯", "Docker सीखूँ या AWS?", "Docker seekhun ya AWS?"),
      ("Course pe course 😵", "Course पे course, फिर भी reject?", "Course pe course, phir bhi reject?"),
      ("Upskill... par kya? 🤷", "Upskill करो, पर क्या?", "Upskill karo, par kya?")],
     "Har job card pe 'Biggest boost': wo ek missing skill jo tumhara score sabse zyada badhayegi.",
     "Fresh jobs ke har card pe Biggest boost: wo missing skill jo score sabse zyada badhaye."),
    ("filters", "matches", MATCHES,
     ("City और work mode से filter करो.", "City aur work mode se filter karo."),
     ("Fresh jobs, सही jobs.", "Fresh jobs, sahi jobs."),
     [("Sirf Bengaluru mein job chahiye 📍", "सिर्फ़ Bengaluru में job चाहिए.", "Sirf Bengaluru mein job chahiye."),
      ("Hybrid job milegi? 🙏", "Hybrid job मिलेगी?", "Hybrid job milegi?"),
      ("Ghar ke paas job? 🏠", "घर के पास job?", "Ghar ke paas job?")],
     "Fresh jobs ko city aur work mode (hybrid, on-site) se filter karo.",
     "Rolesetu ki fresh jobs ko city aur work mode se filter karo."),
    ("company-apply", "apply", APPLY,
     ("Apply सीधा company की site पर.", "Apply seedha company ki site par."),
     ("Direct company से.", "Direct company se."),
     [("Middleman portal? 🙄", "बीच में portal क्यों?", "Beech mein portal kyun?"),
      ("Apply kiya, gaya kahan? 🤷", "Apply किया, गया कहाँ?", "Apply kiya, gaya kahan?"),
      ("Sach mein hiring hai? 🤔", "सच में hiring है?", "Sach mein hiring hai?")],
     "Rolesetu ki fresh jobs pe apply seedha company ki apni careers site pe hota hai.",
     "Fresh jobs pe tum seedha company ki apni careers site pe apply karte ho."),
    ("fast-score", "jobpage", JOB,
     ("Job link डालो, score seconds में.", "Job link daalo, score seconds mein."),
     ("Apply से पहले पता.", "Apply se pehle pata."),
     [("JD padhne mein 20 minute? 😩", "JD पढ़ने में बीस minute?", "JD padhne mein 20 minute?"),
      ("Itna lamba job description 😵", "इतना लंबा job description?", "Itna lamba job description?"),
      ("Main fit hoon ya nahi? 🤔", "मैं fit हूँ या नहीं?", "Main fit hoon ya nahi?")],
     "Job ka link ya description daalo, match score seconds mein: kaunsi skill hai, kaunsi nahi.",
     "Rolesetu mein job link ya description daalo, match score seconds mein milta hai."),
    ("empty-fields", "oneclick", FORM,
     ("सिर्फ़ खाली fields भरता है, तुम्हारा लिखा नहीं बदलता.", "Sirf khaali fields bharta hai, tumhara likha nahi badalta."),
     ("Typing कम, apply ज़्यादा.", "Typing kam, apply zyada."),
     [("Autofill ne sab bigaad diya 😤", "Autofill ने सब बिगाड़ दिया?", "Autofill ne sab bigaad diya?"),
      ("Autofill = galat jagah 🤡", "Chrome autofill, गलत जगह?", "Chrome autofill, galat jagah?"),
      ("Phone number email mein? 💀", "Phone number, email वाले box में?", "Phone number, email wale box mein?")],
     "Rolesetu ka autofill sirf khaali fields bharta hai; jo tumne likha, wo kabhi nahi badalta.",
     "Rolesetu autofill sirf khaali fields bharta hai aur tumhara likha kabhi nahi badalta."),
    ("multi-step", "oneclick", FORM,
     ("Multi step forms और pop up forms भी.", "Multi step forms aur pop up forms bhi."),
     ("एक click.", "Ek click."),
     [("Page 1 of 7 😭", "Page one of seven?", "Page 1 of 7?"),
      ("Workday form again 💀", "फिर से Workday form?", "Phir se Workday form?"),
      ("Next, next, next… 😵", "Next, next, next... खत्म ही नहीं होता.", "Next, next, next... khatam hi nahi hota.")],
     "Lambe multi-step forms aur pop-up window wale forms bhi, Rolesetu autofill sab bharta hai.",
     "Rolesetu autofill multi-step forms aur pop-up forms mein bhi kaam karta hai."),
    ("learns", "oneclick", FORM,
     ("नया answer लिखा? अगली बार खुद भर जाएगा.", "Naya answer likha? Agli baar khud bhar jaayega."),
     ("एक बार लिखो, हमेशा के लिए.", "Ek baar likho, hamesha ke liye."),
     [("Date of birth... phir se 🙄", "Date of birth, फिर से?", "Date of birth, phir se?"),
      ("LinkedIn URL copy paste 😩", "LinkedIn URL copy paste, फिर से?", "LinkedIn URL copy paste, phir se?"),
      ("Graduation year kitni baar? 😤", "Graduation year, कितनी बार?", "Graduation year, kitni baar?")],
     "Jo answer autofill ke paas nahi tha aur tumne likha, wo agle form ke liye save ho jaata hai.",
     "Rolesetu autofill seekhta hai: tumhara naya answer agle form ke liye save hota hai."),
    ("side-panel", "panel", SKILLS,
     ("Score पे click करो, पूरी report side panel में.", "Score pe click karo, poori report side panel mein."),
     ("अब blind apply नहीं.", "Ab blind apply nahi."),
     [("Score toh dikha, par kyun? 🤔", "Score दिखा, पर क्यों?", "Score dikha, par kyun?"),
      ("Sirf number se kya hoga? 🙄", "सिर्फ़ number से क्या होगा?", "Sirf number se kya hoga?"),
      ("Kaunse keywords add karun? 🤔", "कौन से keywords add करूँ?", "Kaun se keywords add karun?")],
     "Score pe click karo: har skill ka verdict, experience check, aur resume mein add karne wale keywords.",
     "Rolesetu ke score pe click karo: side panel mein har skill, experience check aur keywords."),
    ("free", "jobpage", JOB,
     ("Match score, autofill, tracker: सब free.", "Match score, autofill, tracker: sab free."),
     ("No time limit.", "No time limit."),
     [("Har tool paid hai? 😩", "हर tool paid है?", "Har tool paid hai?"),
      ("Free trial khatam 💸", "Free trial खत्म?", "Free trial khatam?"),
      ("Job nahi, paise bhi nahi 😅", "Job नहीं, पैसे भी नहीं?", "Job nahi, paise bhi nahi?")],
     "Free plan mein match score, autofill, tailored resume, tracker aur fresh jobs. Koi time limit nahi.",
     "Rolesetu ka free plan: unlimited match score, autofill, resume tailoring, tracker aur fresh jobs, bina time limit."),
    ("interview-calendar", "tracker", TRACK,
     ("Interview time मिला, calendar में add.", "Interview time mila, calendar mein add."),
     ("सब एक जगह.", "Sab ek jagah."),
     [("Interview kab hai?? 😱", "Interview कब है?", "Interview kab hai?"),
      ("Interview bhool gaya 💀", "Interview भूल गया?", "Interview bhool gaya?"),
      ("Mail mein time tha… kahan? 😵", "Mail में time था, कहाँ गया?", "Mail mein time tha, kahan gaya?")],
     "Interview ka time email se pakad ke calendar mein add karo.",
     "Rolesetu interview emails se time pakad leta hai, jise calendar mein add kar sakte ho."),
]

# Faces that open (path, start, focus) and faces that close.
HOOK_CLIPS = [("v11470", 1, 50), ("v25575", 2.5, 40), ("v32838", 0.5, 50), ("v4508", 0, 50),
              ("v43832", 0, 50), ("v5601", 0.5, 50), ("v32846", 0.5, 50), ("v45922", 0.3, 45),
              ("v4634", 2, 50), ("v32845", 0.2, 50), ("v5722", 2, 50), ("v5598", 0, 50),
              ("v32844", 0.3, 50), ("v32028", 3, 50), ("v49885", 2, 50), ("v45953", 5, 50),
              ("v5416", 1, 50), ("v4526", 1, 50)]
PAYOFF_CLIPS = [("v4760", 1, 50), ("v9075", 4, 60), ("v6153", 2, 50), ("v14830", 4.6, 40),
                ("v16170", 1, 50), ("v48960", 2, 50), ("v24633", 1, 50), ("v5754", 6, 50),
                ("v39791", 2, 50), ("v45460", 2, 50), ("v43831", 1, 50), ("v39782", 2, 50)]
SONGS = [("m369", 12), ("m738", 8), ("m349", 8), ("m281", 8), ("m282", 8), ("m876", 8)]
SIGNUP = {"scene": "signup", "voice": "Free. Link bio में.",
          "text": ["Make your free account", "Continue with Google", "Free · no time limit", "link in bio"],
          "captions": False}


def clip(entry: tuple[str, float, float], voice: str, caption: str, title: str | None = None) -> dict:
    path, start, focus = entry
    line = {"scene": "clip", "clip": {"path": f"media/{path}.mp4", "start": start, "end": start + 4,
                                      "audio": False, "focus": focus},
            "voice": voice, "caption": caption}
    if title:
        line["text"] = [title]
    return line


def main() -> None:
    # Start clean: the folders are named by position, so an older run would leave strays.
    for old in HERE.glob("m[0-9]*"):
        if old.is_dir():
            shutil.rmtree(old)
    plan = []
    for round_ in range(3):
        for topic in TOPICS:
            plan.append((topic, round_))
    plan = plan[:COUNT]
    manifest = []
    for n, ((slug, scene, text, product, payoff, hooks, about_ig, about_yt), round_) in enumerate(plan):
        title, hook_voice, hook_caption = hooks[round_]
        name = f"m{n + 1:02d}-{slug}-{'abc'[round_]}"
        song, song_start = SONGS[n % len(SONGS)]
        lines = [
            clip(HOOK_CLIPS[n % len(HOOK_CLIPS)], hook_voice, hook_caption, title),
            {"scene": scene, "voice": product[0], "caption": product[1], "text": text},
            clip(PAYOFF_CLIPS[n % len(PAYOFF_CLIPS)], payoff[0], payoff[1]),
            SIGNUP,
        ]
        folder = HERE / name
        folder.mkdir(exist_ok=True)
        media = folder / "media"
        if not media.is_symlink():
            media.symlink_to("../../stock/media")
        script = {"voice": "hi-IN-MadhurNeural", "rate": "+22%", "song": f"media/{song}.mp3",
                  "song_start": song_start, "music_volume": 0.18, "lines": lines}
        (folder / "reel.json").write_text(json.dumps(script, indent=2, ensure_ascii=False) + "\n")
        manifest.append({"name": name, "hook": title, "about_ig": about_ig, "about_yt": about_yt})
    (HERE / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    print(f"{len(manifest)} reels written")


if __name__ == "__main__":
    main()
