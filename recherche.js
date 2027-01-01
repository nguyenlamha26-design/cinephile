// Recherche par description : « a thief who enters dreams », « un requin attaque une plage », « người đàn ông bị kẹt trên sao Hỏa ».
// Partagé entre l'outil de mise à jour (qui construit les index) et le site (qui les interroge, sans serveur).
// Index : recherche/cles.json (mots-clés TMDB, en anglais) et recherche/<langue>.json (résumés) : mot réduit -> numéros des films.
globalThis.Recherche = (() => {
  'use strict';
  const net = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/œ/g, 'oe').replace(/['’]/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const STOP = {
    en: 'a an the and or but of to in on at by for with from into onto about as is are was were be been being am it its this that these those there here he she they them his her their him we us our you your i me my mine who whom whose which what when where why how do does did done not no nor so than then too very can could will would should may might must has have had having if while during after before between through over under again once only just also any some all each every other another such own same up down out off both more most one s t d ll re ve film films movie movies cinema story scene plot character characters main called name named remember forgot think something someone somebody thing things like kind looking search find try trying tries get gets got getting goes go going gone come comes make makes made take takes set end ends ending maybe really lot guy guys actor actress starring played plays want wants wanted they',
    fr: 'le la les l un une des de du d et ou mais a au aux en dans sur sous par pour avec sans chez vers entre est sont etait etaient etre ete suis es ai as ont avait avoir ce cet cette ces c ca cela il elle ils elles on nous vous je tu me te se s son sa ses leur leurs mon ma mes ton ta tes notre votre qui que qu quoi dont ou quand comment pourquoi si ne n pas plus moins tres trop aussi comme puis alors apres avant pendant lors tout tous toute toutes meme autre autres y j m t film films histoire scene personnage personnages heros cherche trouver souviens rappelle appelle nomme parle quelqu quelque chose genre fait faire va vont doit doivent peut peuvent veut essaie fin acteur actrice joue mec gars lui deux',
    vi: 'la va cua co cho voi trong tren duoi ngoai khi thi mot nhung cac cai con nay do kia ay rat cung da dang se bi duoc boi vi nen neu nhu tu den ve ra vao len xuong lai di toi ban anh co ho chung no minh ai gi nao sao dau phim bo noi chuyen cau ke tim nho ten nhan vat chinh nguoi roi mà hay hoac sau truoc khong o tai de phai muon cach thu moi nhieu it hon nhat cung het',
  };
  for (const k in STOP) STOP[k] = new Set(STOP[k].split(' '));
  // Réduction grossière des mots : la même à la construction et à la question, c'est tout ce qui compte.
  const racine = {
    en: (m) => { if (m.length < 4) return m; let r = m.replace(/(?:sses)$/, 'ss').replace(/ies$|ied$/, 'y').replace(/ves$/, 'f'); if (r === m) r = m.replace(/([^s])s$/, '$1'); if (r.length > 5) r = r.replace(/(?:ing|edly|ed|ers?|ness|ment|ful|ly)$/, ''); return r.replace(/([bdgklmnprt])\1$/, '$1').replace(/e$/, '').replace(/i$/, 'y') || m; },
    fr: (m) => { if (m.length < 4) return m; let r = m.replace(/eaux$/, 'eau').replace(/aux$/, 'al').replace(/[sx]$/, ''); if (r.length > 5) r = r.replace(/(?:issement|ement|ment|ation|atrice|ateur|euse|eur|aient|ante?|ente?|ait|iere|ier|erie|ees?|er|ez|ir|it|is)$/, ''); return r.replace(/([bcdfglmnprt])\1$/, '$1').replace(/ee?$/, '') || m; },
    vi: (m) => m,
  };
  // Mots d'un texte : en vietnamien, aussi les paires de syllabes (« sao hoa »), car une syllabe seule veut rarement dire quelque chose.
  function mots(texte, langue) {
    const l = net(texte).split(' ').filter(Boolean), o = [];
    l.forEach((m, i) => { if (!STOP[langue].has(m) && (m.length > 1 || /\d/.test(m))) o.push(racine[langue](m)); if (langue === 'vi' && l[i + 1] && !(STOP.vi.has(m) && STOP.vi.has(l[i + 1]))) o.push(m + '_' + l[i + 1]); });
    return o;
  }
  const coder = (carte, min = 1) => Object.fromEntries([...carte].filter(([, l]) => l.length >= min).map(([m, l]) => { let p = 0; return [m, l.map((n) => { const d = n - p; p = n; return d.toString(36); }).join(' ')]; }));
  function construire(textes, langue) {
    const c = new Map(); textes.forEach((t, n) => { if (t) for (const m of new Set(mots(t, langue))) { const l = c.get(m); if (l) l.push(n); else c.set(m, [n]); } });
    for (const [m, l] of c) if (m.includes('_') && l.length < 3) c.delete(m);
    return { n: textes.length, mots: coder(c) };
  }
  // Mots-clés TMDB : l'expression entière (« time_travel ») et ses mots.
  function construireCles(listes) {
    const c = new Map(); listes.forEach((l, n) => { const s = new Set(); for (const k of l || []) { const m = mots(k, 'en'); if (m.length > 1) s.add(m.join('_')); for (const x of m) s.add(x); } for (const x of s) { const p = c.get(x); if (p) p.push(n); else c.set(x, [n]); } });
    return { n: listes.length, mots: coder(c) };
  }

  // Idées : anglais ; français ; vietnamien ; effet (g: genre, l: langue du film, z: série). Un mot d'une colonne fait chercher toute la colonne anglaise.
  const IDEES = `
dream, dreams, subconscious, nightmare, dreaming; reve, reves, rever, songe, cauchemar, inconscient; giấc mơ, ác mộng, nằm mơ
thief, robbery, heist, burglar, steal, stealing, theft; voleur, voleurs, vol, cambriolage, braquage, voler, cambrioleur; tên trộm, kẻ trộm, ăn trộm, vụ cướp, cướp ngân hàng
bank robbery, bank heist; braquage de banque, hold up; cướp ngân hàng
ghost, spirit, haunting, haunted house, supernatural; fantome, fantomes, esprit, hantee, hante, revenant; ma ám, con ma, hồn ma, bóng ma, ma quỷ, nhà ma
demon, possession, exorcism, devil, satan; demon, possede, possedee, exorcisme, diable; quỷ ám, trừ tà, ác quỷ, bị quỷ ám
vampire, vampires, dracula; vampire, vampires; ma cà rồng
werewolf, lycanthrope; loup garou, loups garous; người sói, ma sói
zombie, zombies, undead, living dead; zombie, zombies, mort vivant, morts vivants; xác sống, thây ma, zombie
witch, witchcraft, witches; sorciere, sorcieres, sorcellerie; phù thủy
wizard, magic, sorcerer, school of witchcraft, magician; magie, magicien, sorcier, sorciers, magique; phép thuật, pháp sư, ảo thuật, phù thủy, ma thuật
robot, android, artificial intelligence, cyborg, machine, ai; robot, robots, androide, intelligence artificielle, machine; người máy, rô bốt, trí tuệ nhân tạo, robot
alien, extraterrestrial, alien invasion, ufo, aliens; extraterrestre, extraterrestres, ovni; người ngoài hành tinh, ngoài hành tinh
space, astronaut, spaceship, outer space, spacecraft, nasa; espace, astronaute, vaisseau, vaisseau spatial, cosmonaute; vũ trụ, phi hành gia, tàu vũ trụ, không gian
mars, planet mars; mars; sao hỏa
moon, lunar; lune; mặt trăng
planet; planete; hành tinh
time travel, time machine; voyage dans le temps, voyage temporel, machine a voyager dans le temps, remonte le temps, remonter le temps; du hành thời gian, xuyên không, cỗ máy thời gian, quay ngược thời gian, quay về quá khứ
time loop, same day, groundhog; boucle temporelle, meme jour, meme journee; vòng lặp thời gian, lặp lại một ngày, cùng một ngày
future, dystopia, dystopian; futur, avenir, dystopie; tương lai
post-apocalyptic future, apocalypse, end of the world, doomsday; apocalypse, fin du monde, post apocalyptique; tận thế, hậu tận thế
virus, pandemic, epidemic, outbreak, infection; virus, pandemie, epidemie, contagion; đại dịch, dịch bệnh, vi rút, virus
shark, sharks, shark attack; requin, requins; cá mập
dinosaur, dinosaurs; dinosaure, dinosaures; khủng long
dragon, dragons; dragon, dragons; con rồng, rồng
monster, creature, giant monster, kaiju; monstre, monstres, creature; quái vật, thủy quái
snake, anaconda, snakes; serpent, serpents; con rắn, rắn độc, trăn khổng lồ
spider, spiders; araignee, araignees; con nhện, người nhện
ape, gorilla, monkey, chimpanzee; singe, singes, gorille; con khỉ, khỉ đột, tinh tinh
dog, puppy, dogs; chien, chiens, chiot; con chó, chú chó
cat, cats, kitten; chat, chats, chaton; con mèo, chú mèo
horse, horses, horse racing; cheval, chevaux; con ngựa, đua ngựa
fish, ocean, underwater; poisson, poissons, sous marin; con cá, dưới nước, đáy biển
bear, bears; ours, ourson; con gấu, chú gấu
lion, lions; lion, lions; sư tử
rat, mouse, mice, rats; souris, rat, rats; con chuột, chú chuột
bird, birds, penguin, penguins; oiseau, oiseaux, pingouin, manchot; con chim, chim cánh cụt
whale, dolphin, orca; baleine, dauphin, orque; cá voi, cá heo
toy, toys, doll, dolls; jouet, jouets, poupee, poupees; đồ chơi, búp bê
clown, clowns; clown, clowns; chú hề, tên hề
serial killer, murderer, killer, murder; tueur en serie, tueur, assassin, meurtrier, meurtre, meurtres; giết người hàng loạt, kẻ sát nhân, sát nhân, vụ giết người, kẻ giết người
hitman, assassin, contract killer, hired killer; tueur a gages, assassin; sát thủ
detective, investigation, private detective, police investigation, whodunit; detective, enquete, enqueteur, inspecteur; thám tử, điều tra, phá án
police, cop, police officer, cops, policeman; police, policier, policiers, flic, flics; cảnh sát, công an
undercover, undercover cop, infiltration, mole; infiltre, infiltration, taupe; nằm vùng, gián điệp, nội gián
spy, espionage, secret agent, cia, spies; espion, espions, espionne, agent secret, espionnage; điệp viên, gián điệp, mật vụ
mafia, gangster, organized crime, mobster, mob, gang; mafia, gangster, gangsters, mafieux, parrain; băng đảng, xã hội đen, mafia, trùm mafia
drug, drugs, drug dealer, drug trafficking, cartel, cocaine, addiction; drogue, drogues, trafiquant, dealer, toxicomane, cartel; ma túy, buôn ma túy, nghiện
prison, jail, prison escape, inmate, prisoner; prison, prisonnier, prisonniers, evasion, detenu, bagne; nhà tù, vượt ngục, tù nhân, ở tù
escape, escaping; evasion, echapper, evader, fuir, fuite; trốn thoát, bỏ trốn, chạy trốn
kidnapping, abduction, kidnapped, hostage; enlevement, enleve, enlevee, kidnappe, otage, otages; bắt cóc, con tin
revenge, vengeance, avenge; vengeance, venger, venge; trả thù, báo thù, phục thù
lawyer, court, trial, courtroom, attorney; avocat, avocate, proces, tribunal; luật sư, phiên tòa, tòa án
doctor, hospital, surgeon, nurse; medecin, docteur, hopital, chirurgien, infirmiere; bác sĩ, bệnh viện, y tá
teacher, school, student, classroom; professeur, ecole, eleve, eleves, enseignant, prof; giáo viên, thầy giáo, cô giáo, trường học, học sinh
high school, teenager, teen; lycee, lyceen, adolescent, adolescents, ado; trung học, tuổi teen, thiếu niên
college, university, campus; universite, etudiant, etudiants, fac; đại học, sinh viên
music, musician, singer, band, song, rock band; musique, musicien, chanteur, chanteuse, groupe, chanson; âm nhạc, ca sĩ, ban nhạc, nhạc sĩ, bài hát
piano, pianist; piano, pianiste; đàn piano, dương cầm, nghệ sĩ piano
drummer, drum, jazz; batteur, batterie, jazz; tay trống, chơi trống, nhạc jazz
dance, dancer, dancing, ballet, ballerina; danse, danseur, danseuse, danser, ballet; nhảy múa, vũ công, khiêu vũ, múa ba lê
cooking, chef, restaurant, food, cook, kitchen; cuisine, cuisinier, chef, restaurant, cuisiner, nourriture; nấu ăn, đầu bếp, nhà hàng, món ăn
boxing, boxer, fighter; boxe, boxeur, boxeuse; quyền anh, võ sĩ, đấm bốc
martial arts, kung fu, karate, kung-fu; arts martiaux, kung fu, karate; võ thuật, kung fu, võ sư, karate
football, soccer; football, foot, footballeur; bóng đá, cầu thủ
basketball; basket, basketball, basketteur; bóng rổ
baseball; baseball; bóng chày
race, racing, car race, car chase, street race, race car; course, courses, pilote de course, course de voitures, formule 1; đua xe, tay đua, đường đua
war, soldier, army, battle, battlefield; guerre, soldat, soldats, armee, bataille; chiến tranh, người lính, quân đội, trận chiến; g:War
world war ii, nazi, hitler, wwii, d-day; seconde guerre mondiale, nazi, nazis, deuxieme guerre mondiale, debarquement; thế chiến thứ hai, phát xít, thế chiến 2, đức quốc xã
world war i, trenches; premiere guerre mondiale, tranchees, grande guerre; thế chiến thứ nhất
holocaust, concentration camp, jewish, jews; holocauste, camp de concentration, juif, juifs, shoah; trại tập trung, người do thái, do thái
vietnam war, vietnam, viet cong; guerre du vietnam, vietnam; chiến tranh việt nam, việt nam
king, queen, royalty, kingdom, monarchy; roi, reine, royaume, royal; nhà vua, nữ hoàng, hoàng gia, vương quốc, hoàng đế
princess, prince, castle; princesse, prince, chateau; công chúa, hoàng tử, lâu đài
knight, medieval, middle ages, sword; chevalier, chevaliers, moyen age, medieval, epee; hiệp sĩ, trung cổ, thanh kiếm
samurai, feudal japan, ronin; samourai, samourais; võ sĩ đạo, samurai
ninja; ninja; ninja
pirate, pirates, treasure, treasure hunt; pirate, pirates, tresor; cướp biển, hải tặc, kho báu
roman empire, gladiator, ancient rome; empire romain, gladiateur, rome antique, romain; đấu sĩ, la mã, đấu trường
ancient egypt, mummy, egypt, pharaoh; egypte, momie, pharaon; ai cập, xác ướp
ancient greece, greek mythology, mythology; grece antique, mythologie; hy lạp, thần thoại
viking, vikings; viking, vikings; người viking
cowboy, western, sheriff, bounty hunter, outlaw; cowboy, cow boy, far west, sherif, chasseur de primes; cao bồi, miền viễn tây, viễn tây; g:Western
superhero, superpower, super power, based on comic, masked vigilante; super heros, superheros, super pouvoirs, superpouvoir; siêu anh hùng, siêu năng lực
ship, shipwreck, sinking ship, boat, iceberg, cruise ship; bateau, navire, naufrage, paquebot, iceberg, coule; con tàu, tàu chìm, đắm tàu, chìm tàu, du thuyền, tảng băng
submarine; sous marin; tàu ngầm
plane, airplane, airplane crash, pilot, plane crash, hijacking; avion, pilote, crash, ecrasement, detournement; máy bay, phi công, rơi máy bay
train, trains, railway; train, trains; tàu hỏa, xe lửa, chuyến tàu
island, deserted island, desert island, castaway, stranded; ile, ile deserte, naufrage, echoue; hoang đảo, hòn đảo, đảo hoang, mắc kẹt
survival, stranded, survive, survivor; survie, survivre, survivant, survivants; sống sót, sinh tồn
trapped, confined, locked; coince, coincee, enferme, enfermee, piege, bloque; bị kẹt, mắc kẹt, bị nhốt
mountain, mountaineering, climbing, everest; montagne, alpinisme, alpiniste, escalade; leo núi, ngọn núi
snow, winter, blizzard; neige, hiver, tempete de neige; bão tuyết, tuyết, mùa đông
desert; desert; sa mạc
jungle, rainforest; jungle, foret tropicale; rừng rậm, rừng già
forest, woods; foret, bois; khu rừng, trong rừng
sea, ocean, beach; mer, ocean, plage; biển cả, đại dương, bãi biển, ngoài khơi
earthquake, tsunami, volcano, natural disaster, disaster, tornado, storm; tremblement de terre, seisme, volcan, catastrophe, tornade, tempete; động đất, sóng thần, núi lửa, thảm họa, lốc xoáy, thiên tai
fire, firefighter; incendie, pompier, feu; hỏa hoạn, lính cứu hỏa, đám cháy
christmas, santa claus, christmas eve; noel, pere noel; giáng sinh, ông già noel
halloween; halloween; halloween
wedding, marriage, bride, groom; mariage, noces, mariee, fiancee, se marier; đám cưới, kết hôn, cô dâu, hôn nhân
divorce, separation, custody; divorce, separation; ly hôn, ly dị
love, romance, falling in love, love story; amour, amoureux, amoureuse, romance; tình yêu, yêu nhau, chuyện tình; g:Romance
love triangle, affair, adultery, infidelity, extramarital affair; triangle amoureux, adultere, infidelite, trompe, liaison, amant, maitresse; ngoại tình, tình tay ba
pregnancy, pregnant, baby; enceinte, grossesse, bebe; mang thai, có thai, em bé
father, fatherhood, father son relationship, dad; pere, papa; người cha, người bố, cha con, bố con
mother, motherhood, mom; mere, maman; người mẹ, mẹ con
son; fils; con trai
daughter; fille; con gái
brother, sibling, brothers, siblings; frere, freres; anh em, anh trai, em trai
sister, sisters; soeur, soeurs; chị em, chị gái, em gái
twin, twins, lookalike, doppelganger; jumeau, jumeaux, jumelle, jumelles, sosie; song sinh, sinh đôi, giống hệt
family, family relationships; famille; gia đình; g:Family
grandfather, grandmother, old man, elderly; grand pere, grand mere, vieux, vieil homme, vieille, personne agee; ông nội, bà ngoại, ông ngoại, bà nội, ông già, bà lão, người già
child, children, kid, boy, little girl; enfant, enfants, garcon, petite fille, gamin; đứa trẻ, trẻ em, cậu bé, cô bé
orphan, orphanage, adoption; orphelin, orpheline, orphelinat, adopte; mồ côi, trẻ mồ côi, nhận nuôi
friendship, friend, best friend; amitie, ami, amis, amie; tình bạn, bạn thân, bạn bè
amnesia, memory loss, memory, memories; amnesie, amnesique, perd la memoire, memoire, souvenirs; mất trí nhớ, ký ức, trí nhớ
erase memory, memory erasure; effacer memoire, efface souvenirs; xóa ký ức
mental illness, schizophrenia, insanity, psychiatric hospital, mental institution, asylum; maladie mentale, schizophrene, fou, folie, asile, hopital psychiatrique; tâm thần, tâm thần phân liệt, bệnh viện tâm thần, bị điên
split personality, multiple personality, dual identity; double personnalite, personnalites multiples; đa nhân cách, hai nhân cách
depression, suicide, grief; depression, suicide, deuil; trầm cảm, tự tử, tự sát
autism, savant; autisme, autiste; tự kỷ
genius, mathematician, mathematics, scientist, physicist; genie, mathematicien, mathematiques, scientifique, savant; thiên tài, toán học, nhà toán học, nhà khoa học
inventor, invention, experiment, scientist; inventeur, invention, experience scientifique; nhà phát minh, thí nghiệm
clone, cloning, genetic engineering; clone, clonage, clones; nhân bản
body swap, switch bodies, soul; echange de corps, echangent leurs corps; hoán đổi thân xác, đổi xác
invisible, invisibility; invisible; tàng hình, vô hình
shrinking, miniature, tiny; retreci, retrecis, minuscule, miniature; bị thu nhỏ, tí hon
giant, giants; geant, geants; khổng lồ
immortal, immortality, aging, eternal youth; immortel, immortalite, rajeunir, rajeunit, vieillir; bất tử, trẻ lại, trẻ ra, già đi
virtual reality, simulation, simulated reality, video game; realite virtuelle, simulation, jeu video; thực tế ảo, trò chơi điện tử, thế giới ảo, giả lập
computer, hacker, hacking, internet; ordinateur, pirate informatique, informaticien, hacker; tin tặc, máy tính, hacker
game, deadly game, death game, survival game; jeu, jeu mortel; trò chơi sinh tử, trò chơi
puzzle, riddle, mystery, secret; enigme, enigmes, mystere, secret; câu đố, bí ẩn, bí mật
murder mystery, mansion, whodunit; meurtre, manoir; biệt thự, án mạng
paralyzed, wheelchair, disability, quadriplegic, disabled; paralyse, tetraplegique, fauteuil roulant, handicape, handicap; bị liệt, xe lăn, khuyết tật, tàn tật
blind, blindness, blind person; aveugle; bị mù, mù
deaf, sign language, mute; sourd, sourde, muet, muette, langue des signes; câm, bị điếc, khiếm thính
cancer, terminal illness, disease, illness; cancer, maladie, malade; ung thư, bệnh nan y, bệnh hiểm nghèo
death, afterlife, dying; mort, mourir, au dela; cái chết, thế giới bên kia, kiếp sau
heaven, hell, angel, god; paradis, enfer, ange, dieu; thiên đường, địa ngục, thiên thần
priest, church, nun, religion, pope, faith; pretre, eglise, religieuse, nonne, pape, foi; linh mục, nhà thờ, nữ tu, giáo hoàng
cult, sect, ritual; secte, culte, rituel; giáo phái, tà giáo
writer, novelist, author, book; ecrivain, romancier, livre, auteur; nhà văn, cuốn sách, tiểu thuyết
journalist, reporter, newspaper; journaliste, reporter, journal; nhà báo, phóng viên
painter, artist, painting; peintre, artiste, tableau, peinture; họa sĩ, bức tranh
photographer, photograph; photographe, photo, photos; nhiếp ảnh
filmmaking, actor, hollywood, film industry; tournage, cineaste, hollywood, realisateur; làm phim, diễn viên, đạo diễn
president, politics, politician, white house, election; president, politique, politicien, maison blanche, election; tổng thống, chính trị, nhà trắng
terrorist, terrorism, bomb, bomber; terroriste, terroristes, bombe, attentat; khủng bố, quả bom
nuclear weapons, atomic bomb, nuclear war, hiroshima, nuclear; bombe atomique, nucleaire; bom nguyên tử, hạt nhân
money, wall street, stock market, stockbroker, fraud, millionaire, greed; argent, bourse, escroc, fraude, riche, millionnaire; tiền bạc, chứng khoán, lừa đảo, triệu phú, tỷ phú
poverty, poor, homeless, social class; pauvrete, pauvre, pauvres, sans abri, classe sociale; nghèo khó, người nghèo, vô gia cư, gia đình nghèo
rich, wealth, wealthy, billionaire; riche, riches, milliardaire, richesse; giàu có, nhà giàu, gia đình giàu
con man, con artist, swindler, impostor, false identity; escroc, arnaqueur, imposteur, arnaque, fausse identite; kẻ lừa đảo, giả mạo, giả danh
gambling, casino, poker, las vegas; casino, poker, las vegas, parieur; sòng bạc, đánh bạc, cờ bạc
slavery, slave, racism, segregation; esclavage, esclave, esclaves, racisme, segregation; nô lệ, phân biệt chủng tộc
immigrant, immigration, refugee; immigre, immigration, refugie, refugies, migrant; nhập cư, tị nạn, di cư
gay, lgbt, lesbian, homosexuality, gay theme; gay, homosexuel, lesbienne, homosexualite; đồng tính
maid, servant, butler, nanny; bonne, domestique, servante, nounou, majordome; người giúp việc, người hầu, bảo mẫu
stalker, obsession, home invasion; harceleur, obsession, obsede, intrus; kẻ theo dõi, ám ảnh
torture, cannibal, slasher, gore; torture, cannibale, cannibales; tra tấn, ăn thịt người; g:Horror
found footage; camera a l epaule, images retrouvees; cuộn phim
road trip, journey, traveling; road trip, voyage, traversee; chuyến đi, hành trình, du lịch
vacation, holiday, hotel; vacances, hotel; kỳ nghỉ, khách sạn
new york city, manhattan; new york; new york
paris, france; paris; paris
london, england; londres, angleterre; luân đôn, nước anh
tokyo, japan; tokyo, japon; tokyo, nhật bản
balloon, flying house, balloons; ballon, ballons, maison volante; bóng bay, ngôi nhà bay
wall street, office, boss, job; bureau, patron, travail, emploi; văn phòng, ông chủ, công việc
bet, competition, contest, tournament; concours, competition, tournoi, pari; cuộc thi, giải đấu, cá cược
mermaid, sirens; sirene, sirenes; nàng tiên cá, tiên cá
fairy, fairy tale, elf, elves, dwarf; fee, conte de fees, elfe, elfes, nain, nains; cổ tích, thần tiên, người lùn, yêu tinh
ring, quest, prophecy, chosen one; anneau, quete, prophetie, elu; chiếc nhẫn, lời tiên tri
talking animal, anthropomorphism; animaux qui parlent, animal qui parle; động vật biết nói
emotions, feelings; emotions, emotion; cảm xúc
phone, telephone, phone call; telephone, appel; điện thoại, cuộc gọi
taxi, taxi driver, driver, chauffeur, getaway driver; taxi, chauffeur, conducteur; tài xế, taxi, lái xe
truck, bus; camion, bus, autobus; xe tải, xe buýt
elevator, room, apartment, neighbor; ascenseur, appartement, voisin, voisins, chambre; căn hộ, hàng xóm, thang máy, căn phòng
scary, horror; horreur, effrayant, fait peur, peur; kinh dị, đáng sợ, rùng rợn; g:Horror
funny, comedy, humor; drole, comedie, comique, hilarant; hài hước, phim hài, buồn cười; g:Comedy
cartoon, animation, animated, anime; dessin anime, animation, anime; hoạt hình; g:Animation
musical; comedie musicale; nhạc kịch; g:Music
documentary; documentaire; tài liệu; g:Documentary
science fiction, sci fi, scifi; science fiction; khoa học viễn tưởng, viễn tưởng; g:Sci-Fi
biography, based on true story, biopic, true story; histoire vraie, biographie, biopic, fait vecu; có thật, câu chuyện có thật, tiểu sử
based on novel or book; roman, adapte d un livre; chuyển thể
plot twist, twist ending; retournement, revirement; bất ngờ
tv series, sitcom, miniseries; serie tele, series tele, mini serie, feuilleton, serie, series, tv show; phim bộ, phim truyền hình, phim dài tập; z:1
korean; coreen, coreenne, coree; hàn quốc; l:ko
japanese; japonais, japonaise; nhật bản, phim nhật; l:ja
french; francais, francaise; phim pháp, nước pháp; l:fr
vietnamese; vietnamien, vietnamienne; phim việt, phim việt nam; l:vi
chinese, hong kong; chinois, chinoise, hong kong; trung quốc, hồng kông; l:zh
spanish; espagnol, espagnole; tây ban nha; l:es
italian; italien, italienne; phim ý; l:it
german; allemand, allemande; phim đức; l:de
indian, bollywood; indien, indienne, bollywood; ấn độ; l:hi`.trim().split('\n').map((l) => {
    const [en, fr, vi, effet = ''] = l.split(';').map((x) => x.trim()), liste = (t) => (t || '').split(',').map((x) => x.trim()).filter(Boolean);
    return { en: liste(en), cles: [...new Set(liste(en).map((x) => mots(x, 'en').join('_')).filter(Boolean))], decl: [...new Set([...liste(en), ...liste(fr)].map(net))], vi: liste(vi), effet };
  });

  const langueDe = (q, page) => (/[áãóòõíìĩúũýăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(q.normalize('NFC').replace(/[âêô]/gi, '')) ? 'vi' : (() => { const m = net(q).split(' '), n = (l) => m.filter((x) => STOP[l].has(x)).length / m.length; const s = [['en', n('en') + (page === 'en' ? 0.1 : 0)], ['fr', n('fr') + (/[àâçéèêëîïôûùœ]/i.test(q) ? 0.3 : 0) + (page === 'fr' ? 0.1 : 0)], ['vi', n('vi') * 0.8 + (page === 'vi' ? 0.1 : 0)]].sort((a, b) => b[1] - a[1]); return s[0][1] > 0.15 ? s[0][0] : null; })());

  const cache = new WeakMap();
  const decoder = (idx, mot) => { if (!idx || !Object.hasOwn(idx.mots, mot)) return null; let c = cache.get(idx); if (!c) cache.set(idx, c = new Map()); let l = c.get(mot); if (!l) { let p = 0; c.set(mot, l = idx.mots[mot].split(' ').map((d) => (p += parseInt(d, 36)))); } return l; };
  // Faute de frappe : mot du vocabulaire à une lettre près (oubliée, ajoutée, changée ou inversée).
  const proche = (a, b) => { if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i); return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)); };
  const corriger = (idx, mot) => { if (!idx || mot.length < 5) return null; let m = null, n = 0; for (const k in idx.mots) if (k.length > 3 && proche(mot, k)) { const t = idx.mots[k].length; if (t > n) { n = t; m = k; } } return m; };

  // question : texte libre. index : { cles, en, fr, vi } (ceux qui sont chargés). films : dans l'ordre de l'index, avec y, g, l, n, cleTout.
  // Rend [numéro du film, score, part des idées retrouvées], du meilleur au moins bon.
  const REGLAGES = { base: 0.3, puissance: 1, renom: 1 };
  function chercher(question, langue, index, films, reglages = REGLAGES) {
    const lg = langueDe(question, langue) || langue, brut = ' ' + question.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ', plat = ' ' + net(question) + ' ', N = films.length;
    const jetons = net(question).split(' ').filter(Boolean), groupeDe = new Array(jetons.length).fill(-1), groupes = [], effets = { g: new Set(), l: new Set(), z: new Set() };
    const placer = (idee, phrase) => { const p = phrase.split(' '); for (let i = 0; i + p.length <= jetons.length; i++) if (p.every((m, k) => jetons[i + k] === m)) {
      let g = groupeDe.slice(i, i + p.length).find((x) => x >= 0); if (g === undefined) { g = groupes.length; groupes.push({ idees: new Set(), exacts: [], jetons: new Set() }); }
      for (let k = 0; k < p.length; k++) { groupeDe[i + k] = g; groupes[g].jetons.add(i + k); } groupes[g].idees.add(idee); return true; } return false; };
    // Expressions les plus longues d'abord : « voyage dans le temps » avant « voyage ».
    const trouvees = []; const sansAccent = lg === 'vi' && brut === plat;
    for (const idee of IDEES) { for (const d of idee.decl) if ((lg !== 'vi' || d.length > 4) && plat.includes(' ' + d + ' ')) trouvees.push([idee, d]); if (lg === 'vi') for (const v of idee.vi) if (sansAccent ? v.includes(' ') && plat.includes(' ' + net(v) + ' ') : brut.includes(' ' + v.normalize('NFC') + ' ')) trouvees.push([idee, net(v)]); }
    trouvees.sort((a, b) => b[1].split(' ').length - a[1].split(' ').length);
    const couverts = new Set(); for (const [idee, p] of trouvees) { const l = p.split(' ').length; if (l === 1) { const i = jetons.indexOf(p); if (couverts.has(i)) continue; } if (placer(idee, p)) { if (l > 1) { const i = jetons.findIndex((_, k) => p.split(' ').every((m, j) => jetons[k + j] === m)); for (let k = 0; k < l; k++) couverts.add(i + k); } if (idee.effet) effets[idee.effet[0]].add(idee.effet.slice(2)); } }
    // Décennie : « 90s », « années 90 », « thập niên 90 », « 1994 ».
    let annees = null; const dec = plat.match(/ (?:annees|thap nien|nhung nam|nam) (?:19|20)?(\d)0 | (?:19|20)?(\d)0s /), an = plat.match(/ ((?:19|20)\d\d) /);
    if (dec) { const c = +(dec[1] ?? dec[2]); const b = (c <= 2 ? 2000 : 1900) + c * 10; annees = [b, b + 9]; } else if (an) annees = [+an[1] - 1, +an[1] + 1];
    jetons.forEach((m, i) => {
      if (/^\d+s?$/.test(m) && annees) return; const vide = STOP[lg].has(m) || (lg !== 'vi' && m.length < 2), g0 = groupeDe[i]; if (vide && g0 < 0 && lg !== 'vi') return;
      let g = g0; if (g < 0) { g = groupes.length; groupes.push({ idees: new Set(), exacts: [], jetons: new Set([i]) }); }
      if (!vide) groupes[g].exacts.push([lg, racine[lg](m), lg === 'vi' ? 0.35 : 1, m]); if (lg !== 'en' && !vide && m.length > 3) groupes[g].exacts.push(['en', racine.en(m), 0.8, m]);
      if (lg === 'vi' && jetons[i + 1]) groupes[g].exacts.push(['vi', m + '_' + jetons[i + 1], 1]);
      if (lg === 'en' && jetons[i + 1] && !STOP.en.has(jetons[i + 1])) groupes[g].exacts.push(['cles', racine.en(m) + '_' + racine.en(jetons[i + 1]), 1.5]);
    });
    const score = new Float64Array(N), couvre = new Float64Array(N); let total = 0;
    const idf = (l) => Math.log(1 + N / (l.length + 5));
    for (const g of groupes) {
      const best = new Map(), voir = (l, poids) => { if (!l) return; const s = idf(l) * poids; for (const n of l) { const a = best.get(n); best.set(n, a === undefined ? s : Math.max(a, s) + 0.25 * Math.min(a, s)); } };
      for (const [ou, m, p, entier] of g.exacts) {
        if (ou === 'cles') { voir(decoder(index.cles, m), p); continue; }
        let l = decoder(index[ou], m); if (!l && ou === lg && lg !== 'vi') { const c = corriger(index[ou], m); if (c) l = decoder(index[ou], c); } voir(l, p);
        if (ou === 'en') voir(decoder(index.cles, m), 1.3 * p);
        if (entier && entier.length > 2 && ou === lg) { const t = []; films.forEach((f, n) => { if ((' ' + f.cleTout + ' ').includes(' ' + entier + ' ')) t.push(n); }); if (t.length) voir(t, lg === 'vi' ? 0.3 : 0.9); }
      }
      for (const idee of g.idees) idee.cles.forEach((c, k) => { const f = k ? 0.85 : 1; voir(decoder(index.cles, c), 1.2 * f); if (!c.includes('_')) voir(decoder(index.en, c), 0.8 * f); });
      if (!best.size) continue; const poids = Math.max(...best.values()); total += poids;
      for (const [n, s] of best) { score[n] += s; couvre[n] += Math.min(1, s / poids + 0.35) * poids; }
    }
    const o = [];
    for (let n = 0; n < N; n++) {
      if (!score[n]) continue; const f = films[n], part = total ? couvre[n] / total : 0; let s = score[n] * (reglages.base + part) ** reglages.puissance * (1 + reglages.renom * Math.log10(1 + (f.n || 0)) ** 2);
      if (annees) s *= f.y >= annees[0] && f.y <= annees[1] ? 1.5 : 0.5;
      for (const g of effets.g) s *= f.g?.includes(g) ? 1.25 : 0.7; if (effets.z.size) s *= f.z ? 1.8 : 0.3; for (const l of effets.l) s *= (f.l || 'en') === l ? 1.8 : 0.4;
      o.push([n, s, part]);
    }
    if (!o.length && (annees || effets.g.size || effets.l.size || effets.z.size)) films.forEach((f, n) => { if ((!annees || (f.y >= annees[0] && f.y <= annees[1])) && (!effets.z.size || f.z) && [...effets.g].every((g) => f.g?.includes(g)) && [...effets.l].every((l) => (f.l || 'en') === l)) o.push([n, f.pond || f.v || 0, 1]); });
    return o.sort((a, b) => b[1] - a[1]);
  }
  // Une description, ou un simple titre ? Trois mots pleins, ou deux qui forment une idée connue.
  const decrit = (q) => { const lg = langueDe(q) || 'en', m = net(q).split(' ').filter((x) => x && !STOP[lg].has(x)); return m.length >= 3 || (net(q).split(' ').length >= 4 && m.length >= 1); };
  return { net, mots, construire, construireCles, chercher, langueDe, decrit };
})();
