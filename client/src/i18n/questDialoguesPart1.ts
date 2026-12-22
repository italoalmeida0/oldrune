// Open OldRune — Classic F2P Quests Localization (Part 1: server/systems/quests.ts)
// Covers 100% of dialogue lines, option buttons, chat messages, overhead shouts & reward strings
// for all 12 Classic F2P Quests in server/systems/quests.ts (EN -> PT-BR & ES).
//
// HARD RULE: 100% of prose, instructions, options, and chat messages are translated into natural
// idiomatic Brazilian Portuguese (pt-BR) and Spanish (es), while preserving ALL proper names
// (NPCs, Items, Places, Spells, Prayers, and Quest Titles) in their original English.

export type ExactTranslationMap = Record<string, { 'pt-BR': string; es: string }>;

export interface PatternTranslationRule {
  pattern: RegExp;
  'pt-BR': string | ((...args: string[]) => string);
  es: string | ((...args: string[]) => string);
}

const COOK_MISSING_PARTS: Record<string, { 'pt-BR': string; es: string }> = {
  '1 Egg (Chicken Coop east of River Lum)': {
    'pt-BR': '1 Egg (Chicken Coop a leste de River Lum)',
    es: '1 Egg (Chicken Coop al este de River Lum)',
  },
  '1 Bucket of Milk (milk the Dairy Cow east of Lumbridge)': {
    'pt-BR': '1 Bucket of Milk (ordenhe a Dairy Cow a leste de Lumbridge)',
    es: '1 Bucket of Milk (ordeña la Dairy Cow al este de Lumbridge)',
  },
  '1 Pot of Flour (pick Wheat & grind at Mill Lane Mill)': {
    'pt-BR': '1 Pot of Flour (colha Wheat e moa em Mill Lane Mill)',
    es: '1 Pot of Flour (recoge Wheat y muélelo en Mill Lane Mill)',
  },
};

const PRYSIN_NEED_PARTS: Record<string, { 'pt-BR': string; es: string }> = {
  "Sir Prysin's Key (flush Palace drain w/ Bucket of Water)": {
    'pt-BR': "Sir Prysin's Key (enxágue o ralo do palácio com Bucket of Water)",
    es: "Sir Prysin's Key (vierte un Bucket of Water en el desagüe del palacio)",
  },
  "Captain Rovin's Key (upstairs in Varrock Palace)": {
    'pt-BR': "Captain Rovin's Key (no andar de cima de Varrock Palace)",
    es: "Captain Rovin's Key (en el piso superior de Varrock Palace)",
  },
  "Wizard Traiborn's Key (25 bones at Wizards' Tower 1F)": {
    'pt-BR': "Wizard Traiborn's Key (25 Bones no 1º andar da Wizards' Tower)",
    es: "Wizard Traiborn's Key (25 Bones en el piso 1 de Wizards' Tower)",
  },
  "Sir Prysin's Key (bring Bucket of Water to me or flush Varrock Sewers Manhole)": {
    'pt-BR': "Sir Prysin's Key (traga um Bucket of Water para mim ou lave o Varrock Sewers Manhole)",
    es: "Sir Prysin's Key (tráeme un Bucket of Water o vierte agua en Varrock Sewers Manhole)",
  },
  "Captain Rovin's Key (Varrock Palace 1F)": {
    'pt-BR': "Captain Rovin's Key (1º andar de Varrock Palace)",
    es: "Captain Rovin's Key (piso 1 de Varrock Palace)",
  },
  "Wizard Traiborn's Key (25 Bones at Wizards' Tower 1F)": {
    'pt-BR': "Wizard Traiborn's Key (25 Bones no 1º andar da Wizards' Tower)",
    es: "Wizard Traiborn's Key (25 Bones en el piso 1 de Wizards' Tower)",
  },
};

const SKILL_NAME_MAP: Record<string, { 'pt-BR': string; es: string }> = {
  Attack: { 'pt-BR': 'Ataque', es: 'Ataque' },
  Defence: { 'pt-BR': 'Defesa', es: 'Defensa' },
  Strength: { 'pt-BR': 'Força', es: 'Fuerza' },
  Hitpoints: { 'pt-BR': 'Vida', es: 'Vida' },
  Ranged: { 'pt-BR': 'Distância', es: 'Distancia' },
  Prayer: { 'pt-BR': 'Oração', es: 'Oración' },
  Magic: { 'pt-BR': 'Magia', es: 'Magia' },
  Cooking: { 'pt-BR': 'Culinária', es: 'Cocina' },
  Woodcutting: { 'pt-BR': 'Corte de Lenha', es: 'Tala' },
  Fletching: { 'pt-BR': 'Arco e Flecha', es: 'Arquería' },
  Fishing: { 'pt-BR': 'Pesca', es: 'Pesca' },
  Firemaking: { 'pt-BR': 'Arte do Fogo', es: 'Fuego' },
  Crafting: { 'pt-BR': 'Artesanato', es: 'Artesanía' },
  Smithing: { 'pt-BR': 'Metalurgia', es: 'Herrería' },
  Mining: { 'pt-BR': 'Mineração', es: 'Minería' },
  Herblore: { 'pt-BR': 'Herbologia', es: 'Herboristería' },
  Agility: { 'pt-BR': 'Agilidade', es: 'Agilidad' },
  Thieving: { 'pt-BR': 'Furto', es: 'Robo' },
  Slayer: { 'pt-BR': 'Extermínio', es: 'Exterminio' },
  Runecrafting: { 'pt-BR': 'Criação de Runas', es: 'Creación de Runas' },
  Farming: { 'pt-BR': 'Agricultura', es: 'Agricultura' },
  Construction: { 'pt-BR': 'Construção', es: 'Construcción' },
  Hunter: { 'pt-BR': 'Caça', es: 'Caza' },
};

function translateSemicolonList(
  raw: string,
  table: Record<string, { 'pt-BR': string; es: string }>,
  lang: 'pt-BR' | 'es'
): string {
  return raw
    .split('; ')
    .map((part) => table[part]?.[lang] ?? part)
    .join('; ');
}

export const EXACT_MAP: ExactTranslationMap = {
  // ============================================================================
  // DELRITH SUMMON & OVERHEAD
  // ============================================================================
  'I AM DELRITH! VARROCK SHALL BURN!': {
    'pt-BR': 'EU SOU DELRITH! VARROCK IRÁ QUEIMAR!',
    es: '¡SOY DELRITH! ¡VARROCK ARDERÁ!',
  },
  "The ancient demon Delrith bursts forth from the Dark Wizards' Stone Circle! Wield Silverlight to banish him!": {
    'pt-BR': "O antigo demônio Delrith irrompe do Dark Wizards' Stone Circle! Empunhe Silverlight para bani-lo!",
    es: "¡El antiguo demonio Delrith surge del Dark Wizards' Stone Circle! ¡Empuña Silverlight para desterrarlo!",
  },

  // ============================================================================
  // 1. COOK'S ASSISTANT — Lumbridge Cook
  // ============================================================================
  "What am I to do?! I'm in terrible trouble!": {
    'pt-BR': 'O que vou fazer?! Estou em sérios apuros!',
    es: '¡¿Qué voy a hacer?! ¡Estoy en un lío terrible!',
  },
  "It's Duke Horacio's birthday today and I completely forgot to buy the ingredients for his cake!": {
    'pt-BR': 'Hoje é aniversário de Duke Horacio e eu esqueci completamente de comprar os ingredientes para o bolo dele!',
    es: '¡Hoy es el cumpleaños de Duke Horacio y se me olvidó por completo comprar los ingredientes para su pastel!',
  },
  "I'm always happy to help a cook in distress.": {
    'pt-BR': 'Fico sempre feliz em ajudar um cozinheiro em apuros.',
    es: 'Siempre estoy feliz de ayudar a un cocinero en apuros.',
  },
  "I'm busy right now, sorry.": {
    'pt-BR': 'Estou ocupado agora, desculpe.',
    es: 'Estoy ocupado ahora mismo, lo siento.',
  },
  "You have started the quest: Cook's Assistant!": {
    'pt-BR': "Você iniciou a missão: Cook's Assistant!",
    es: "¡Has comenzado la misión: Cook's Assistant!",
  },
  'Oh thank you, thank you! I need three fresh ingredients:': {
    'pt-BR': 'Oh, muito obrigado, obrigado! Preciso de três ingredientes frescos:',
    es: '¡Oh, gracias, muchas gracias! Necesito tres ingredientes frescos:',
  },
  '1 Egg (from the Chicken Coop east across River Lum), 1 Bucket of Milk (from the Dairy Cow east of Lumbridge), and 1 Pot of Flour (pick Wheat north-west and mill it at Mill Lane Mill)!': {
    'pt-BR': '1 Egg (do Chicken Coop a leste atravessando River Lum), 1 Bucket of Milk (da Dairy Cow a leste de Lumbridge) e 1 Pot of Flour (colha Wheat a noroeste e moa em Mill Lane Mill)!',
    es: '¡1 Egg (del Chicken Coop al este cruzando River Lum), 1 Bucket of Milk (de la Dairy Cow al este de Lumbridge) y 1 Pot of Flour (recoge Wheat al noroeste y muélelo en Mill Lane Mill)!',
  },
  'Oh dear, oh dear... I suppose the Duke will have my head!': {
    'pt-BR': 'Oh céus, oh céus... Acho que o Duque vai querer a minha cabeça!',
    es: '¡Oh cielos, oh cielos... Supongo que el Duque pedirá mi cabeza!',
  },
  'You brought everything! A fresh Egg, a Bucket of Milk, and a Pot of Flour!': {
    'pt-BR': 'Você trouxe tudo! Um Egg fresco, um Bucket of Milk e um Pot of Flour!',
    es: '¡Lo trajiste todo! ¡Un Egg fresco, un Bucket of Milk y un Pot of Flour!',
  },
  'You have saved my job! Please accept my eternal gratitude — and feel free to use my Cook-o-matic 100 range anytime!': {
    'pt-BR': 'Você salvou o meu emprego! Por favor, aceite minha eterna gratidão — e sinta-se à vontade para usar meu fogão Cook-o-matic 100 quando quiser!',
    es: '¡Has salvado mi trabajo! Acepta mi eterna gratitud — ¡y siéntete libre de usar mi cocina Cook-o-matic 100 cuando quieras!',
  },
  'You no longer have all the remaining ingredients!': {
    'pt-BR': 'Você não tem mais todos os ingredientes restantes!',
    es: '¡Ya no tienes todos los ingredientes restantes!',
  },
  'How are you getting on with the birthday cake ingredients?': {
    'pt-BR': 'Como está indo com os ingredientes do bolo de aniversário?',
    es: '¿Cómo vas con los ingredientes del pastel de cumpleaños?',
  },
  'The Duke loved his birthday cake! You are welcome to use my Cook-o-matic range whenever you like — it burns far less food.': {
    'pt-BR': 'O Duque adorou o bolo de aniversário! Você pode usar meu fogão Cook-o-matic sempre que quiser — ele queima muito menos comida.',
    es: '¡Al Duque le encantó su pastel de cumpleaños! Puedes usar mi cocina Cook-o-matic siempre que quieras — quema mucha menos comida.',
  },

  // ============================================================================
  // 2. SHEEP SHEARER — Fred the Farmer
  // ============================================================================
  "What are you doing on my land? You're not the one who keeps leaving my gates open, are you?": {
    'pt-BR': 'O que você está fazendo nas minhas terras? Não é você quem vive deixando meus portões abertos, é?',
    es: '¿Qué haces en mis tierras? No serás tú quien siempre deja mis portones abiertos, ¿verdad?',
  },
  "Actually, if you're looking for work, I'm short on time and need 20 Balls of Wool!": {
    'pt-BR': 'Na verdade, se estiver procurando trabalho, estou sem tempo e preciso de 20 Balls of Wool!',
    es: 'En realidad, si buscas trabajo, ¡ando corto de tiempo y necesito 20 Balls of Wool!',
  },
  "I'm looking for a quest — I'll get your wool!": {
    'pt-BR': 'Estou procurando uma missão — eu consigo a sua lã!',
    es: 'Busco una misión — ¡yo conseguiré tu lana!',
  },
  'No thanks, I have other errands.': {
    'pt-BR': 'Não, obrigado, tenho outros afazeres.',
    es: 'No gracias, tengo otros recados.',
  },
  'You have started the quest: Sheep Shearer!': {
    'pt-BR': 'Você iniciou a missão: Sheep Shearer!',
    es: '¡Has comenzado la misión: Sheep Shearer!',
  },
  'Grand! Bring me 20 Balls of Wool and I will pay you 60 coins.': {
    'pt-BR': 'Ótimo! Traga-me 20 Balls of Wool e eu lhe pagarei 60 moedas.',
    es: '¡Estupendo! Tráeme 20 Balls of Wool y te pagaré 60 monedas.',
  },
  'There is a spare pair of Shears right here in my house. Shear the sheep in the pen and spin the wool on the 1st floor of Lumbridge Castle!': {
    'pt-BR': 'Há um par sobressalente de Shears bem aqui na minha casa. Tosquie as ovelhas no cercado e fie a lã no 1º andar de Lumbridge Castle!',
    es: 'Hay un par de Shears de sobra aquí mismo en mi casa. ¡Esquila las ovejas en el corral e hila la lana en el 1.er piso de Lumbridge Castle!',
  },
  'Suit yourself, city folk!': {
    'pt-BR': 'Como quiser, pessoal da cidade!',
    es: '¡Como gustes, gente de ciudad!',
  },
  'Well I never — all 20 Balls of Wool, spun nice and neat!': {
    'pt-BR': 'Ora, vejam só — todas as 20 Balls of Wool, fiadas com capricho!',
    es: '¡Vaya sorpresa — las 20 Balls of Wool, hiladas bien prolijas!',
  },
  'Here are your 60 coins, friend. Pleasure doing business with you!': {
    'pt-BR': 'Aqui estão suas 60 moedas, amigo. Foi um prazer fazer negócios com você!',
    es: 'Aquí tienes tus 60 monedas, amigo. ¡Un placer hacer negocios contigo!',
  },
  'Shear the sheep outside with Shears and spin the wool at Lumbridge Castle (1st floor).': {
    'pt-BR': 'Tosquie as ovelhas lá fora com Shears e fie a lã em Lumbridge Castle (1º andar).',
    es: 'Esquila las ovejas afuera con Shears e hila la lana en Lumbridge Castle (1.er piso).',
  },
  'Thanks again for shearing my flock! Feel free to shear them whenever you need wool.': {
    'pt-BR': 'Obrigado novamente por tosquiar meu rebanho! Fique à vontade para tosquiá-las sempre que precisar de lã.',
    es: '¡Gracias de nuevo por esquilar mi rebaño! Puedes esquilarlas siempre que necesites lana.',
  },

  // ============================================================================
  // 3. GOBLIN DIPLOMACY — General Wartface & General Bentnoze
  // ============================================================================
  'General Wartface: "Green armour best! Much more gobliny!"': {
    'pt-BR': 'General Wartface: "Armadura verde melhor! Muito mais goblínica!"',
    es: 'General Wartface: "¡Armadura verde mejor! ¡Mucho más goblin!"',
  },
  'General Bentnoze: "No! Red armour best! Scares humans more!"': {
    'pt-BR': 'General Bentnoze: "Não! Armadura vermelha melhor! Assusta humanos mais!"',
    es: 'General Bentnoze: "¡No! ¡Armadura roja mejor! ¡Asusta más a humanos!"',
  },
  'Both generals glare at you. "Hey human! Settle this argument!"': {
    'pt-BR': 'Os dois generais encaram você. "Ei humano! Resolve essa discussão!"',
    es: 'Ambos generales te fulminan con la mirada. "¡Oye humano! ¡Resuelve esta discusión!"',
  },
  'Do you want me to pick an armour colour for you?': {
    'pt-BR': 'Vocês querem que eu escolha uma cor de armadura para vocês?',
    es: '¿Quieren que elija un color de armadura para ustedes?',
  },
  "I'll leave you two to argue.": {
    'pt-BR': 'Vou deixar vocês dois discutindo.',
    es: 'Los dejaré discutiendo a los dos.',
  },
  'You have started the quest: Goblin Diplomacy!': {
    'pt-BR': 'Você iniciou a missão: Goblin Diplomacy!',
    es: '¡Has comenzado la misión: Goblin Diplomacy!',
  },
  'Hmm... maybe try something totally new! Bring us ORANGE goblin armour first!': {
    'pt-BR': 'Hmm... talvez tentar algo totalmente novo! Traz pra gente armadura goblin LARANJA primeiro!',
    es: 'Hmm... ¡tal vez probar algo totalmente nuevo! ¡Tráenos primero armadura goblin NARANJA!',
  },
  '(Tip: Find 3 Goblin Mails around camp or from Goblins, and buy Orange & Blue dyes from Aggie in Draynor Village!)': {
    'pt-BR': '(Dica: Encontre 3 Goblin Mail pelo acampamento ou de Goblins, e compre Orange Dye e Blue Dye com Aggie em Draynor Village!)',
    es: '(Consejo: ¡Encuentra 3 Goblin Mail por el campamento o de Goblins, y compra Orange Dye y Blue Dye a Aggie en Draynor Village!)',
  },
  'Bah! Useless human! Green best! — No, red best!': {
    'pt-BR': 'Bah! Humano inútil! Verde melhor! — Não, vermelho melhor!',
    es: '¡Bah! ¡Humano inútil! ¡Verde mejor! — ¡No, rojo mejor!',
  },
  'Ooh, orange goblin mail! Let us try it on...': {
    'pt-BR': 'Ooh, Goblin Mail laranja! Deixa a gente experimentar...',
    es: '¡Ooh, Goblin Mail naranja! Déjanos probarla...',
  },
  'Blegh! No, I look like a giant pumpkin! Bring us BLUE goblin armour next!': {
    'pt-BR': 'Eca! Não, pareço uma abóbora gigante! Traz pra gente armadura goblin AZUL agora!',
    es: '¡Puaj! ¡No, parezco una calabaza gigante! ¡Tráenos armadura goblin AZUL ahora!',
  },
  'The generals disliked orange armour. Bring them Blue Goblin Mail next.': {
    'pt-BR': 'Os generais não gostaram da armadura laranja. Leve Blue Goblin Mail para eles em seguida.',
    es: 'A los generales no les gustó la armadura naranja. Llévales Blue Goblin Mail a continuación.',
  },
  'Where is our ORANGE goblin mail?!': {
    'pt-BR': 'Cadê nossa Goblin Mail LARANJA?!',
    es: '¡¿Dónde está nuestra Goblin Mail NARANJA?!',
  },
  'Use Orange Dye (or mix Red + Yellow Dye from Aggie in Draynor) on a piece of Goblin Mail!': {
    'pt-BR': 'Use Orange Dye (ou misture Red Dye + Yellow Dye de Aggie em Draynor) em uma Goblin Mail!',
    es: '¡Usa Orange Dye (o mezcla Red Dye + Yellow Dye de Aggie en Draynor) en una Goblin Mail!',
  },
  'Let us see how blue goblin mail looks...': {
    'pt-BR': 'Vamos ver como a Goblin Mail azul fica...',
    es: 'Veamos cómo queda la Goblin Mail azul...',
  },
  'Ugh! Blue looks awful! Wait... what about plain old BROWN goblin armour?': {
    'pt-BR': 'Argh! Azul fica horrível! Espera... e que tal a velha armadura goblin MARROM simples?',
    es: '¡Puaj! ¡El azul se ve horrible! Espera... ¿y qué tal la armadura goblin MARRÓN normal de siempre?',
  },
  'Bring us plain brown Goblin Mail!': {
    'pt-BR': 'Traz pra gente uma Goblin Mail marrom comum!',
    es: '¡Tráenos una Goblin Mail marrón normal!',
  },
  'The generals disliked blue armour too! Bring them plain Brown Goblin Mail.': {
    'pt-BR': 'Os generais também não gostaram da armadura azul! Leve uma Goblin Mail marrom comum para eles.',
    es: '¡A los generales tampoco les gustó la armadura azul! Llévales una Goblin Mail marrón normal.',
  },
  'We want to try BLUE goblin mail next! Use Blue Dye from Aggie in Draynor on Goblin Mail.': {
    'pt-BR': 'Queremos experimentar Goblin Mail AZUL agora! Use Blue Dye de Aggie em Draynor em uma Goblin Mail.',
    es: '¡Queremos probar Goblin Mail AZUL ahora! Usa Blue Dye de Aggie en Draynor en una Goblin Mail.',
  },
  'YES! Plain brown goblin armour is magnificent! We both agree!': {
    'pt-BR': 'SIM! Armadura goblin marrom simples é magnífica! Nós dois concordamos!',
    es: '¡SÍ! ¡La armadura goblin marrón normal es magnífica! ¡Ambos estamos de acuerdo!',
  },
  'You very smart human! Take this shiny Gold Bar as a reward!': {
    'pt-BR': 'Você humano muito esperto! Pega essa Gold Bar brilhante de recompensa!',
    es: '¡Tú humano muy listo! ¡Toma esta Gold Bar brillante como recompensa!',
  },
  'Bring us plain brown Goblin Mail so we can see how it looks!': {
    'pt-BR': 'Traz pra gente uma Goblin Mail marrom comum pra gente ver como fica!',
    es: '¡Tráenos una Goblin Mail marrón normal para ver cómo se ve!',
  },
  'Brown armour best! Both generals happy now!': {
    'pt-BR': 'Armadura marrom melhor! Dois generais felizes agora!',
    es: '¡Armadura marrón mejor! ¡Ambos generales felices ahora!',
  },

  // ============================================================================
  // 4. THE RESTLESS GHOST — Father Aereck, Father Urhney, Restless Ghost
  // ============================================================================
  'Welcome to the church of holy Saradomin, young adventurer.': {
    'pt-BR': 'Bem-vindo à igreja do sagrado Saradomin, jovem aventureiro.',
    es: 'Bienvenido a la iglesia del sagrado Saradomin, joven aventurero.',
  },
  'Alas, I am deeply troubled — a restless ghost has been haunting our graveyard to the south!': {
    'pt-BR': 'Infelizmente, estou profundamente perturbado — um fantasma inquieto tem assombrado nosso cemitério ao sul!',
    es: 'Ay, estoy profundamente preocupado — ¡un fantasma inquieto ha estado rondando nuestro cementerio al sur!',
  },
  "I'm looking for a quest — I'll help put the ghost to rest!": {
    'pt-BR': 'Estou procurando uma missão — vou ajudar o fantasma a descansar em paz!',
    es: 'Busco una misión — ¡ayudaré a darle descanso al fantasma!',
  },
  'Sounds spooky, I should go.': {
    'pt-BR': 'Parece assustador, melhor eu ir.',
    es: 'Suena espeluznante, mejor me voy.',
  },
  'You have started the quest: The Restless Ghost!': {
    'pt-BR': 'Você iniciou a missão: The Restless Ghost!',
    es: '¡Has comenzado la misión: The Restless Ghost!',
  },
  'Bless you! Go south-west into Lumbridge Swamp and find my old mentor, Father Urhney, in his shed.': {
    'pt-BR': 'Que seja abençoado! Vá para sudoeste até Lumbridge Swamp e encontre meu antigo mentor, Father Urhney, em sua cabana.',
    es: '¡Bendito seas! Ve al suroeste hacia Lumbridge Swamp y encuentra a mi antiguo mentor, Father Urhney, en su cabaña.',
  },
  'He knows how mortals can speak with the spirits of the dead!': {
    'pt-BR': 'Ele sabe como os mortais podem falar com os espíritos dos mortos!',
    es: '¡Él sabe cómo los mortales pueden hablar con los espíritus de los muertos!',
  },
  'May Saradomin guide your footsteps nonetheless.': {
    'pt-BR': 'Que Saradomin guie seus passos mesmo assim.',
    es: 'Que Saradomin guíe tus pasos de todos modos.',
  },
  'Please seek out Father Urhney in his shed in Lumbridge Swamp to the south-west.': {
    'pt-BR': 'Por favor, procure Father Urhney em sua cabana em Lumbridge Swamp, a sudoeste.',
    es: 'Por favor, busca a Father Urhney en su cabaña en Lumbridge Swamp, al suroeste.',
  },
  'Equip the Amulet of Ghostspeak from Father Urhney and open the coffin in our graveyard just south of the church.': {
    'pt-BR': 'Equipe o Amulet of Ghostspeak de Father Urhney e abra o caixão no nosso cemitério logo ao sul da igreja.',
    es: 'Equipa el Amulet of Ghostspeak de Father Urhney y abre el ataúd en nuestro cementerio justo al sur de la iglesia.',
  },
  "The ghost's skull was hidden in the Wizards' Tower Basement! Travel south of Draynor, climb down the ladder, and search the altar.": {
    'pt-BR': "O crânio do fantasma foi escondido no Wizards' Tower Basement! Viaje ao sul de Draynor, desça a escada e vasculhe o altar.",
    es: "¡El cráneo del fantasma fue escondido en Wizards' Tower Basement! Viaja al sur de Draynor, baja la escalera y registra el altar.",
  },
  'You recovered the Muddy Skull! Use it on the coffin in the graveyard south of here to give the spirit peace.': {
    'pt-BR': 'Você recuperou o Muddy Skull! Use-o no caixão no cemitério ao sul daqui para dar paz ao espírito.',
    es: '¡Recuperaste el Muddy Skull! Úsalo en el ataúd del cementerio al sur de aquí para darle paz al espíritu.',
  },
  'Thank you again for laying the poor soul in our graveyard to rest. May Saradomin bless you!': {
    'pt-BR': 'Obrigado novamente por dar descanso à pobre alma do nosso cemitério. Que Saradomin o abençoe!',
    es: 'Gracias de nuevo por dar descanso a la pobre alma de nuestro cementerio. ¡Que Saradomin te bendiga!',
  },
  'Go away! I am meditating!': {
    'pt-BR': 'Vá embora! Estou meditando!',
    es: '¡Vete! ¡Estoy meditando!',
  },
  'Unless Father Aereck sent you on urgent church business, leave a hermit in peace!': {
    'pt-BR': 'A menos que Father Aereck tenha enviado você por um assunto urgente da igreja, deixe um eremita em paz!',
    es: '¡A menos que Father Aereck te haya enviado por un asunto urgente de la iglesia, deja en paz a un ermitaño!',
  },
  'Father Aereck sent you about a ghost in Lumbridge Graveyard? Honestly, that man cannot handle a single spirit on his own!': {
    'pt-BR': 'Father Aereck mandou você por causa de um fantasma em Lumbridge Graveyard? Francamente, aquele homem não consegue lidar com um único espírito sozinho!',
    es: '¿Father Aereck te envió por un fantasma en Lumbridge Graveyard? ¡Francamente, ese hombre no puede lidiar con un solo espíritu por su cuenta!',
  },
  'Here — take this Amulet of Ghostspeak. Wear it around your neck, open the coffin in the graveyard, and ask the ghost what it wants.': {
    'pt-BR': 'Aqui — pegue este Amulet of Ghostspeak. Coloque-o no pescoço, abra o caixão no cemitério e pergunte ao fantasma o que ele quer.',
    es: 'Toma — lleva este Amulet of Ghostspeak. Póntelo en el cuello, abre el ataúd en el cementerio y pregúntale al fantasma qué quiere.',
  },
  'Father Urhney hands you an Amulet of Ghostspeak. Equip it and open the Lumbridge Graveyard coffin!': {
    'pt-BR': 'Father Urhney lhe entrega um Amulet of Ghostspeak. Equipe-o e abra o caixão de Lumbridge Graveyard!',
    es: '¡Father Urhney te entrega un Amulet of Ghostspeak. Equípalo y abre el ataúd de Lumbridge Graveyard!',
  },
  'Lost your Amulet of Ghostspeak already?! *Sigh* Take this spare one and try not to drop it in the swamp.': {
    'pt-BR': 'Já perdeu seu Amulet of Ghostspeak?! *Suspiro* Pegue este sobressalente e tente não deixá-lo cair no pântano.',
    es: '¡¿Ya perdiste tu Amulet of Ghostspeak?! *Suspiro* Toma este de repuesto e intenta no dejarlo caer al pantano.',
  },
  'You already have the Amulet of Ghostspeak. Now let me meditate in peace!': {
    'pt-BR': 'Você já tem o Amulet of Ghostspeak. Agora deixe-me meditar em paz!',
    es: 'Ya tienes el Amulet of Ghostspeak. ¡Ahora déjame meditar en paz!',
  },
  'You cannot understand the ghost! Equip an Amulet of Ghostspeak first.': {
    'pt-BR': 'Você não consegue entender o fantasma! Equipe um Amulet of Ghostspeak primeiro.',
    es: '¡No puedes entender al fantasma! Equipa primero un Amulet of Ghostspeak.',
  },
  'Wooo wooo wooo! Woooo wooo!': {
    'pt-BR': 'Uuuu uuuu uuuu! Uuuuu uuuu!',
    es: '¡Uuuu uuuu uuuu! ¡Uuuuu uuuu!',
  },
  'Oh! A mortal who can understand me!': {
    'pt-BR': 'Oh! Um mortal que consegue me entender!',
    es: '¡Oh! ¡Un mortal que puede entenderme!',
  },
  "I cannot rest because a wicked warlock stole my skull and hid it upon an altar in the Wizards' Tower Basement, south of Draynor Village!": {
    'pt-BR': "Não consigo descansar porque um bruxo maligno roubou meu crânio e o escondeu sobre um altar no Wizards' Tower Basement, ao sul de Draynor Village!",
    es: "¡No puedo descansar porque un brujo malvado robó mi cráneo y lo escondió sobre un altar en Wizards' Tower Basement, al sur de Draynor Village!",
  },
  'Please retrieve my skull and place it back in my coffin!': {
    'pt-BR': 'Por favor, recupere meu crânio e coloque-o de volta no meu caixão!',
    es: '¡Por favor, recupera mi cráneo y vuélvelo a colocar en mi ataúd!',
  },
  "The Restless Ghost asked you to recover his skull from the Wizards' Tower Basement.": {
    'pt-BR': "Restless Ghost pediu para você recuperar o crânio dele no Wizards' Tower Basement.",
    es: "Restless Ghost te pidió que recuperes su cráneo de Wizards' Tower Basement.",
  },
  "My skull is hidden on an altar in the Wizards' Tower Basement, south of Draynor Village. Beware the warlock guarding it!": {
    'pt-BR': "Meu crânio está escondido em um altar no Wizards' Tower Basement, ao sul de Draynor Village. Cuidado com o bruxo que o guarda!",
    es: "Mi cráneo está escondido en un altar en Wizards' Tower Basement, al sur de Draynor Village. ¡Cuidado con el brujo que lo vigila!",
  },
  'You found my skull! Please use the Muddy Skull on my coffin so I may finally rest!': {
    'pt-BR': 'Você encontrou meu crânio! Por favor, use o Muddy Skull no meu caixão para que eu possa finalmente descansar!',
    es: '¡Encontraste mi cráneo! ¡Por favor, usa el Muddy Skull en mi ataúd para que pueda descansar al fin!',
  },
  'Thank you, kind mortal. I am finally at peace.': {
    'pt-BR': 'Obrigado, gentil mortal. Finalmente estou em paz.',
    es: 'Gracias, amable mortal. Por fin estoy en paz.',
  },

  // ============================================================================
  // 5. RUNE MYSTERIES + DRAGON SLAYER SHIELD — Duke Horacio, Sedridor, Aubury
  // ============================================================================
  'Greetings, citizen. I am Duke Horacio of Lumbridge.': {
    'pt-BR': 'Saudações, cidadão. Eu sou Duke Horacio de Lumbridge.',
    es: 'Saludos, ciudadano. Soy Duke Horacio de Lumbridge.',
  },
  'How may I assist you today?': {
    'pt-BR': 'Como posso ajudá-lo hoje?',
    es: '¿Cómo puedo ayudarte hoy?',
  },
  'I seek a shield that will protect me from dragonbreath.': {
    'pt-BR': 'Procuro um escudo que me proteja contra sopro de dragão.',
    es: 'Busco un escudo que me proteja del aliento de dragón.',
  },
  'I wanted to ask about another matter (Rune Mysteries).': {
    'pt-BR': 'Eu queria perguntar sobre outro assunto (Rune Mysteries).',
    es: 'Quería preguntar sobre otro asunto (Rune Mysteries).',
  },
  'Duke Horacio hands you an Anti-dragon shield! Equip it when fighting Elvarg or Red Dragons.': {
    'pt-BR': 'Duke Horacio lhe entrega um Anti-dragon shield! Equipe-o ao enfrentar Elvarg ou Red Dragons.',
    es: '¡Duke Horacio te entrega un Anti-dragon shield! Equípalo al luchar contra Elvarg o Red Dragons.',
  },
  'A dragon on Crandor Island?! Take this Anti-dragon shield from my royal armoury at once!': {
    'pt-BR': 'Um dragão em Crandor Island?! Pegue este Anti-dragon shield do meu arsenal real imediatamente!',
    es: '¡¿Un dragón en Crandor Island?! ¡Toma este Anti-dragon shield de mi armería real de inmediato!',
  },
  'Equip it in your shield slot — it absorbs the brunt of deadly dragonfire!': {
    'pt-BR': 'Equipe-o no espaço de escudo — ele absorve a maior parte do fogo de dragão mortal!',
    es: '¡Equípalo en tu ranura de escudo — absorbe la mayor parte del letal fuego de dragón!',
  },
  "My servants unearthed a mysterious Air Talisman in the castle grounds. Would you deliver it to Archmage Sedridor at the Wizards' Tower?": {
    'pt-BR': "Meus servos desenterraram um misterioso Air Talisman nos terrenos do castelo. Você poderia entregá-lo a Archmage Sedridor na Wizards' Tower?",
    es: "Mis sirvientes desenterraron un misterioso Air Talisman en los terrenos del castillo. ¿Se lo entregarías a Archmage Sedridor en Wizards' Tower?",
  },
  'Certainly, Your Grace — I will deliver the talisman!': {
    'pt-BR': 'Certamente, Vossa Graça — eu entregarei o talismã!',
    es: '¡Por supuesto, Su Gracia — entregaré el talismán!',
  },
  'Perhaps another time, Your Grace.': {
    'pt-BR': 'Talvez em outra ocasião, Vossa Graça.',
    es: 'Quizás en otro momento, Su Gracia.',
  },
  'You have started the quest: Rune Mysteries!': {
    'pt-BR': 'Você iniciou a missão: Rune Mysteries!',
    es: '¡Has comenzado la misión: Rune Mysteries!',
  },
  "Splendid! Take this Air Talisman to Archmage Sedridor in the basement of the Wizards' Tower, south of Draynor Village.": {
    'pt-BR': "Esplêndido! Leve este Air Talisman para Archmage Sedridor no subsolo da Wizards' Tower, ao sul de Draynor Village.",
    es: "¡Espléndido! Lleva este Air Talisman a Archmage Sedridor en el sótano de Wizards' Tower, al sur de Draynor Village.",
  },
  'Lumbridge is proud of your runecrafting discoveries! Stay safe against that dragon.': {
    'pt-BR': 'Lumbridge tem orgulho das suas descobertas em Criação de Runas! Cuide-se contra aquele dragão.',
    es: '¡Lumbridge está orgulloso de tus descubrimientos en Creación de Runas! Cuídate de ese dragón.',
  },
  "Best of luck assisting Archmage Sedridor at the Wizards' Tower!": {
    'pt-BR': "Boa sorte ajudando Archmage Sedridor na Wizards' Tower!",
    es: "¡Mucha suerte ayudando a Archmage Sedridor en Wizards' Tower!",
  },
  'Very well. Speak to me again should you change your mind.': {
    'pt-BR': 'Muito bem. Fale comigo novamente caso mude de ideia.',
    es: 'Muy bien. Habla conmigo de nuevo si cambias de opinión.',
  },
  "Misplaced the Air Talisman? Fortunately my guards found another — take it to Archmage Sedridor in the Wizards' Tower Basement!": {
    'pt-BR': "Perdeu o Air Talisman? Felizmente meus guardas encontraram outro — leve-o a Archmage Sedridor no Wizards' Tower Basement!",
    es: "¿Extraviaste el Air Talisman? Por suerte mis guardias hallaron otro — ¡llévalo a Archmage Sedridor en Wizards' Tower Basement!",
  },
  "Please deliver the Air Talisman to Archmage Sedridor in the Wizards' Tower Basement south of Draynor.": {
    'pt-BR': "Por favor, entregue o Air Talisman a Archmage Sedridor no Wizards' Tower Basement, ao sul de Draynor.",
    es: "Por favor, entrega el Air Talisman a Archmage Sedridor en Wizards' Tower Basement, al sur de Draynor.",
  },
  'Best of luck assisting Archmage Sedridor with his magical research!': {
    'pt-BR': 'Boa sorte ajudando Archmage Sedridor com sua pesquisa mágica!',
    es: '¡Mucha suerte ayudando a Archmage Sedridor con su investigación mágica!',
  },
  'Word reached me that you helped rediscover the ancient art of Runecrafting! Lumbridge is proud of you.': {
    'pt-BR': 'Soube que você ajudou a redescobrir a antiga arte da Criação de Runas! Lumbridge tem orgulho de você.',
    es: '¡Me llegaron noticias de que ayudaste a redescubrir el antiguo arte de la Creación de Runas! Lumbridge está orgulloso de ti.',
  },
  "Welcome, adventurer, to the basement of the Wizards' Tower! I am Archmage Sedridor.": {
    'pt-BR': "Bem-vindo, aventureiro, ao subsolo da Wizards' Tower! Eu sou Archmage Sedridor.",
    es: "¡Bienvenido, aventurero, al sótano de Wizards' Tower! Soy Archmage Sedridor.",
  },
  'If you seek a scholarly task, speak with Duke Horacio upstairs in Lumbridge Castle.': {
    'pt-BR': 'Se procura uma tarefa acadêmica, fale com Duke Horacio no andar de cima de Lumbridge Castle.',
    es: 'Si buscas una tarea erudita, habla con Duke Horacio en el piso superior de Lumbridge Castle.',
  },
  'By Saradomin — an authentic Air Talisman! Duke Horacio did well to send this to me!': {
    'pt-BR': 'Por Saradomin — um autêntico Air Talisman! Duke Horacio fez muito bem em enviar isto para mim!',
    es: '¡Por Saradomin — un auténtico Air Talisman! ¡Duke Horacio hizo bien en enviármelo!',
  },
  'Please take this sealed Research Package to my colleague Aubury at his Rune Shop in south-east Varrock.': {
    'pt-BR': 'Por favor, leve este Research Package lacrado ao meu colega Aubury na Rune Shop dele no sudeste de Varrock.',
    es: 'Por favor, lleva este Research Package sellado a mi colega Aubury en su Rune Shop al sureste de Varrock.',
  },
  "Archmage Sedridor gives you a Research Package for Aubury at Varrock's Rune Shop.": {
    'pt-BR': "Archmage Sedridor lhe entrega um Research Package para Aubury na Varrock's Rune Shop.",
    es: "Archmage Sedridor te entrega un Research Package para Aubury en Varrock's Rune Shop.",
  },
  'Duke Horacio sent you? Please bring the Air Talisman in your inventory so I can examine it!': {
    'pt-BR': 'Duke Horacio enviou você? Por favor, traga o Air Talisman no seu inventário para que eu possa examiná-lo!',
    es: '¿Te envió Duke Horacio? ¡Por favor, trae el Air Talisman en tu inventario para que pueda examinarlo!',
  },
  'Lost the Research Package? Here is a duplicate copy — deliver it straight to Aubury in Varrock!': {
    'pt-BR': 'Perdeu o Research Package? Aqui está uma cópia reserva — entregue-a direto para Aubury em Varrock!',
    es: '¿Perdiste el Research Package? Aquí tienes una copia duplicada — ¡entrégasela directamente a Aubury en Varrock!',
  },
  "Please deliver my Research Package to Aubury at Varrock's Rune Shop in south-east Varrock.": {
    'pt-BR': "Por favor, entregue meu Research Package para Aubury na Varrock's Rune Shop no sudeste de Varrock.",
    es: "Por favor, entrega mi Research Package a Aubury en Varrock's Rune Shop al sureste de Varrock.",
  },
  "Aubury's Research Notes! Incredible — his calculations confirm how to enter the Runecrafting Altars!": {
    'pt-BR': 'As Research Notes de Aubury! Incrível — os cálculos dele confirmam como entrar nos altares de Criação de Runas!',
    es: '¡Las Research Notes de Aubury! ¡Increíble — sus cálculos confirman cómo entrar a los altares de Creación de Runas!',
  },
  'Take back this Air Talisman and use it on the Mysterious Ruins west of Varrock to craft Air Runes from Rune Essence!': {
    'pt-BR': 'Pegue de volta este Air Talisman e use-o nas Mysterious Ruins a oeste de Varrock para criar Air Runes a partir de Rune Essence!',
    es: '¡Toma de vuelta este Air Talisman y úsalo en las Mysterious Ruins al oeste de Varrock para fabricar Air Runes a partir de Rune Essence!',
  },
  'Did Aubury give you his Research Notes? Bring them to me in your inventory!': {
    'pt-BR': 'Aubury lhe deu suas Research Notes? Traga-as para mim no seu inventário!',
    es: '¿Te dio Aubury sus Research Notes? ¡Tráemelas en tu inventario!',
  },
  'Need another Air Talisman for the Mysterious Ruins west of Varrock? Here you go, fellow Runecrafter!': {
    'pt-BR': 'Precisa de outro Air Talisman para as Mysterious Ruins a oeste de Varrock? Aqui está, colega criador de runas!',
    es: '¿Necesitas otro Air Talisman para las Mysterious Ruins al oeste de Varrock? ¡Aquí tienes, colega creador de runas!',
  },
  'Use your Air Talisman at the Mysterious Ruins west of Varrock to enter the Air Altar Temple and bind Rune Essence!': {
    'pt-BR': 'Use seu Air Talisman nas Mysterious Ruins a oeste de Varrock para entrar no Air Altar Temple e vincular Rune Essence!',
    es: '¡Usa tu Air Talisman en las Mysterious Ruins al oeste de Varrock para entrar al Air Altar Temple y vincular Rune Essence!',
  },
  'Ah! A sealed Research Package from Archmage Sedridor!': {
    'pt-BR': 'Ah! Um Research Package lacrado de Archmage Sedridor!',
    es: '¡Ah! ¡Un Research Package sellado de Archmage Sedridor!',
  },
  '*Aubury studies the parchment intently, scribbling frantic diagrams.*': {
    'pt-BR': '*Aubury estuda o pergaminho atentamente, rabiscando diagramas frenéticos.*',
    es: '*Aubury estudia el pergamino con atención, garabateando diagramas frenéticos.*',
  },
  'Fascinating! Hurry back to Archmage Sedridor with these Research Notes at once!': {
    'pt-BR': 'Fascinante! Volte depressa para Archmage Sedridor com estas Research Notes imediatamente!',
    es: '¡Fascinante! ¡Regresa de inmediato con Archmage Sedridor con estas Research Notes!',
  },
  'Aubury gives you his Research Notes. Return them to Archmage Sedridor!': {
    'pt-BR': 'Aubury lhe entrega suas Research Notes. Leve-as de volta a Archmage Sedridor!',
    es: 'Aubury te entrega sus Research Notes. ¡Devuélveselas a Archmage Sedridor!',
  },
  'Archmage Sedridor sent a package? Bring the Research Package in your inventory so I can inspect it (or right-click Trade to browse my Rune Shop).': {
    'pt-BR': 'Archmage Sedridor enviou um pacote? Traga o Research Package no seu inventário para que eu possa inspecioná-lo (ou clique com o botão direito em Negociar para ver minha Rune Shop).',
    es: '¿Archmage Sedridor envió un paquete? Trae el Research Package en tu inventario para que pueda inspeccionarlo (o haz clic derecho en Comerciar para ver mi Rune Shop).',
  },
  'Misplaced my Research Notes? Luckily I kept a copy — bring them straight back to Archmage Sedridor!': {
    'pt-BR': 'Perdeu minhas Research Notes? Felizmente guardei uma cópia — leve-as direto de volta para Archmage Sedridor!',
    es: '¿Extraviaste mis Research Notes? Por suerte guardé una copia — ¡llévaselas directamente a Archmage Sedridor!',
  },
  "Don't delay — deliver my Research Notes back to Archmage Sedridor in the Wizards' Tower Basement!": {
    'pt-BR': "Não demore — entregue minhas Research Notes de volta a Archmage Sedridor no Wizards' Tower Basement!",
    es: "¡No te demores — entrega mis Research Notes de vuelta a Archmage Sedridor en Wizards' Tower Basement!",
  },

  // ============================================================================
  // 6. VAMPYRE SLAYER — Morgan & Dr. Harlow
  // ============================================================================
  'Please, adventurer, help our village! A terrifying vampyre named Count Draynor lurks in the manor crypt to the north!': {
    'pt-BR': 'Por favor, aventureiro, ajude nossa vila! Um vampiro aterrorizante chamado Count Draynor espreita na cripta da mansão ao norte!',
    es: '¡Por favor, aventurero, ayuda a nuestra aldea! ¡Un vampiro aterrador llamado Count Draynor acecha en la cripta de la mansión al norte!',
  },
  'Will you help us slay this monster?': {
    'pt-BR': 'Você nos ajudará a matar este monstro?',
    es: '¿Nos ayudarás a derrotar a este monstruo?',
  },
  "Ok, I'm up for an adventure!": {
    'pt-BR': 'Tudo bem, topo uma aventura!',
    es: '¡De acuerdo, me apunto a la aventura!',
  },
  'No thanks, vampyres are too dangerous.': {
    'pt-BR': 'Não, obrigado, vampiros são perigosos demais.',
    es: 'No gracias, los vampiros son demasiado peligrosos.',
  },
  'You have started the quest: Vampyre Slayer!': {
    'pt-BR': 'Você iniciou a missão: Vampyre Slayer!',
    es: '¡Has comenzado la misión: Vampyre Slayer!',
  },
  'Thank you! Seek out my friend Dr. Harlow at the Blue Moon Inn in Varrock — he knows how to slay a vampyre.': {
    'pt-BR': 'Obrigado! Procure meu amigo Dr. Harlow na Blue Moon Inn em Varrock — ele sabe como matar um vampiro.',
    es: '¡Gracias! Busca a mi amigo Dr. Harlow en la Blue Moon Inn en Varrock — él sabe cómo matar a un vampiro.',
  },
  'Oh, and check the cupboard upstairs in my house for some Garlic; vampyres despise the smell!': {
    'pt-BR': 'Ah, e procure no armário do andar de cima da minha casa por um pouco de Garlic; vampiros detestam o cheiro!',
    es: '¡Ah, y revisa el armario del piso de arriba de mi casa para encontrar algo de Garlic; los vampiros detestan su olor!',
  },
  'Oh dear... whatever shall become of Draynor Village?': {
    'pt-BR': 'Oh céus... o que será de Draynor Village?',
    es: 'Oh cielos... ¿qué será de Draynor Village?',
  },
  'Find Dr. Harlow at the Blue Moon Inn in south Varrock — and grab a clove of Garlic from the cupboard upstairs!': {
    'pt-BR': 'Encontre Dr. Harlow na Blue Moon Inn ao sul de Varrock — e pegue um dente de Garlic no armário lá em cima!',
    es: '¡Encuentra a Dr. Harlow en la Blue Moon Inn al sur de Varrock — y toma un diente de Garlic del armario de arriba!',
  },
  "Take Dr. Harlow's Stake, a Hammer, and Garlic into Draynor Manor Crypt to the north and defeat Count Draynor!": {
    'pt-BR': 'Leve a Stake de Dr. Harlow, um Hammer e Garlic para a Draynor Manor Crypt ao norte e derrote Count Draynor!',
    es: '¡Lleva la Stake de Dr. Harlow, un Hammer y Garlic a Draynor Manor Crypt al norte y derrota a Count Draynor!',
  },
  'You slew Count Draynor! Draynor Village will sing songs of your bravery for generations!': {
    'pt-BR': 'Você matou Count Draynor! Draynor Village cantará canções sobre sua bravura por gerações!',
    es: '¡Derrotaste a Count Draynor! ¡Draynor Village cantará canciones sobre tu valentía durante generaciones!',
  },
  '*Hic* Buy me a drink, why dontcha? Old Harlow has seen enough monsters for one lifetime.': {
    'pt-BR': '*Hic* Me paga uma bebida, que tal? O velho Harlow já viu monstros o bastante para uma vida inteira.',
    es: '*Hip* Invítame a un trago, ¿sí? El viejo Harlow ya ha visto suficientes monstruos para toda una vida.',
  },
  'Morgan sent you to slay Count Draynor? *Hic* Is that a fresh mug of Varrock Beer I see?': {
    'pt-BR': 'Morgan mandou você matar Count Draynor? *Hic* Isso que estou vendo é uma caneca fresca de Beer de Varrock?',
    es: '¿Morgan te envió a matar a Count Draynor? *Hip* ¿Es esa una jarra fresca de Beer de Varrock lo que veo?',
  },
  'Here, have a cold beer on me!': {
    'pt-BR': 'Aqui, tome uma cerveja gelada por minha conta!',
    es: '¡Toma, una cerveza fría por mi cuenta!',
  },
  'Not right now.': {
    'pt-BR': 'Agora não.',
    es: 'Ahora no.',
  },
  'You need a Beer in your inventory to give Dr. Harlow!': {
    'pt-BR': 'Você precisa de uma Beer no seu inventário para dar a Dr. Harlow!',
    es: '¡Necesitas una Beer en tu inventario para dársela a Dr. Harlow!',
  },
  'Dr. Harlow hands you a sharp wooden Stake! Bring a Hammer and Garlic to Draynor Manor Crypt.': {
    'pt-BR': 'Dr. Harlow lhe entrega uma Stake de madeira afiada! Leve um Hammer e Garlic para Draynor Manor Crypt.',
    es: '¡Dr. Harlow te entrega una Stake de madera afilada! Lleva un Hammer y Garlic a Draynor Manor Crypt.',
  },
  '*Glug glug* Ahh, much better! Now listen closely:': {
    'pt-BR': '*Glug glug* Ahh, bem melhor! Agora ouça com atenção:',
    es: '*Glug glug* ¡Ahh, mucho mejor! Ahora escucha bien:',
  },
  'Take this wooden Stake AND bring a Hammer in your pack to deliver the final blow to Count Draynor in Draynor Manor Crypt!': {
    'pt-BR': 'Leve esta Stake de madeira E carregue um Hammer na mochila para dar o golpe final em Count Draynor na Draynor Manor Crypt!',
    es: '¡Lleva esta Stake de madera Y un Hammer en tu mochila para asestar el golpe final a Count Draynor en Draynor Manor Crypt!',
  },
  "Carry Garlic from Morgan's upstairs cupboard too — it weakens the beast considerably!": {
    'pt-BR': 'Leve também o Garlic do armário no andar de cima da casa de Morgan — isso enfraquece a fera consideravelmente!',
    es: '¡Lleva también Garlic del armario del piso de arriba de Morgan — debilita enormemente a la bestia!',
  },
  'Come back when you feel generous, friend... *Hic*': {
    'pt-BR': 'Volte quando estiver se sentindo generoso, amigo... *Hic*',
    es: 'Vuelve cuando te sientas generoso, amigo... *Hip*',
  },
  'Morgan sent you about Count Draynor? *Hic* Buy me a Beer first and I will tell you everything!': {
    'pt-BR': 'Morgan mandou você sobre Count Draynor? *Hic* Pague-me uma Beer primeiro e eu conto tudo!',
    es: '¿Morgan te envió por Count Draynor? *Hip* ¡Cómprame una Beer primero y te lo contaré todo!',
  },
  '(The Bartender right here at the Blue Moon Inn sells Beer for 2 coins.)': {
    'pt-BR': '(O Bartender aqui mesmo na Blue Moon Inn vende Beer por 2 moedas.)',
    es: '(El Bartender aquí mismo en la Blue Moon Inn vende Beer por 2 monedas.)',
  },
  'Lost your Stake? Good thing I whittle spares — here you go! Remember to carry a Hammer too!': {
    'pt-BR': 'Perdeu sua Stake? Ainda bem que entalho reservas — aqui está! Lembre-se de carregar um Hammer também!',
    es: '¿Perdiste tu Stake? Qué suerte que tallo repuestos — ¡aquí tienes! ¡Recuerda llevar también un Hammer!',
  },
  "Carry your Stake, a Hammer, and Garlic down the stairs inside Draynor Manor and open Count Draynor's coffin!": {
    'pt-BR': 'Leve sua Stake, um Hammer e Garlic escada abaixo dentro de Draynor Manor e abra o caixão de Count Draynor!',
    es: '¡Lleva tu Stake, un Hammer y Garlic escaleras abajo dentro de Draynor Manor y abre el ataúd de Count Draynor!',
  },
  "Cheers to Gielinor's newest Vampyre Slayer! *Hic*": {
    'pt-BR': 'Um brinde ao mais novo caçador de vampiros de Gielinor! *Hic*',
    es: '¡Un brindis por el nuevo cazavampiros de Gielinor! *Hip*',
  },

  // ============================================================================
  // 7. ROMEO & JULIET — Romeo, Juliet, Father Lawrence, Varrock Apothecary
  // ============================================================================
  'Oh, woe is me! Romeo, Romeo, why must my heart ache so?!': {
    'pt-BR': 'Oh, pobre de mim! Romeo, Romeo, por que meu coração precisa doer tanto?!',
    es: '¡Oh, desdichado de mí! ¡¿Romeo, Romeo, por qué debe dolerme tanto el corazón?!',
  },
  'Kind traveller, have you seen my beloved Juliet? Her father forbids us from meeting!': {
    'pt-BR': 'Gentil viajante, você viu minha amada Juliet? O pai dela nos proíbe de nos encontrarmos!',
    es: 'Amable viajero, ¿has visto a mi amada Juliet? ¡Su padre nos prohíbe vernos!',
  },
  'Yes, I can deliver a message to Juliet for you!': {
    'pt-BR': 'Sim, posso entregar uma mensagem para Juliet por você!',
    es: '¡Sí, puedo entregarle un mensaje a Juliet de tu parte!',
  },
  'Sorry Romeo, I have my own problems.': {
    'pt-BR': 'Desculpe, Romeo, tenho meus próprios problemas.',
    es: 'Lo siento, Romeo, tengo mis propios problemas.',
  },
  'You have started the quest: Romeo & Juliet!': {
    'pt-BR': 'Você iniciou a missão: Romeo & Juliet!',
    es: '¡Has comenzado la misión: Romeo & Juliet!',
  },
  'Oh joyous day! Please find Juliet upstairs in the house west of Varrock Square (above the Blue Moon Inn) and tell her I love her!': {
    'pt-BR': 'Oh dia feliz! Por favor, encontre Juliet no andar de cima da casa a oeste de Varrock Square (acima da Blue Moon Inn) e diga a ela que eu a amo!',
    es: '¡Oh día dichoso! ¡Por favor, encuentra a Juliet en el piso de arriba de la casa al oeste de Varrock Square (sobre la Blue Moon Inn) y dile que la amo!',
  },
  'Alas! A cruel world indeed...': {
    'pt-BR': 'Ai de mim! Um mundo verdadeiramente cruel...',
    es: '¡Ay! Un mundo realmente cruel...',
  },
  'Please find Juliet upstairs west of Varrock Square and tell her Romeo waits by the fountain!': {
    'pt-BR': 'Por favor, encontre Juliet no andar de cima a oeste de Varrock Square e diga a ela que Romeo espera junto à fonte!',
    es: '¡Por favor, encuentra a Juliet en el piso de arriba al oeste de Varrock Square y dile que Romeo espera junto a la fuente!',
  },
  'A letter from my sweet Juliet! *Romeo reads it tearfully.*': {
    'pt-BR': 'Uma carta da minha doce Juliet! *Romeo lê entre lágrimas.*',
    es: '¡Una carta de mi dulce Juliet! *Romeo la lee entre lágrimas.*',
  },
  'She says we should consult Father Lawrence at Varrock Church to the north-east! Please hurry to Father Lawrence!': {
    'pt-BR': 'Ela diz que devemos consultar Father Lawrence em Varrock Church a nordeste! Por favor, corra até Father Lawrence!',
    es: '¡Dice que debemos consultar a Father Lawrence en Varrock Church al noreste! ¡Por favor, date prisa en ir con Father Lawrence!',
  },
  "Romeo read Juliet's message. Speak to Father Lawrence at Varrock Church!": {
    'pt-BR': 'Romeo leu a mensagem de Juliet. Fale com Father Lawrence em Varrock Church!',
    es: '¡Romeo leyó el mensaje de Juliet. Habla con Father Lawrence en Varrock Church!',
  },
  'Please hurry to Father Lawrence at Varrock Church north-east of the square to see how Juliet and I can be together!': {
    'pt-BR': 'Por favor, corra até Father Lawrence em Varrock Church a nordeste da praça para descobrir como Juliet e eu podemos ficar juntos!',
    es: '¡Por favor, corre con Father Lawrence a Varrock Church al noreste de la plaza para ver cómo Juliet y yo podemos estar juntos!',
  },
  'What?! Juliet drank a sleeping potion and fell into a deep trance?!': {
    'pt-BR': 'O quê?! Juliet bebeu uma poção do sono e caiu em transe profundo?!',
    es: '¡¿Qué?! ¡¿Juliet bebió una poción somnífera y cayó en un trance profundo?!',
  },
  'Wait... she is only sleeping, you say? Ah! Well then, I suppose I had better go find her cousin Phillipa instead — what a relief! Thank you for all your help, friend!': {
    'pt-BR': 'Espere... ela está apenas dormindo, você diz? Ah! Bom, então acho melhor eu ir atrás da prima dela, Phillipa — que alívio! Obrigado por toda a sua ajuda, amigo!',
    es: 'Espera... ¿dices que solo está durmiendo? ¡Ah! Bueno, entonces supongo que mejor voy a buscar a su prima Phillipa — ¡qué alivio! ¡Gracias por toda tu ayuda, amigo!',
  },
  'Did Father Lawrence devise a plan? Bring the Cadava Potion from the Varrock Apothecary to Juliet upstairs, then hurry back to tell me!': {
    'pt-BR': 'Father Lawrence bolou um plano? Leve a Cadava Potion do Varrock Apothecary para Juliet lá em cima e depois corra de volta para me contar!',
    es: '¿Ideó un plan Father Lawrence? ¡Lleva la Cadava Potion del Varrock Apothecary a Juliet arriba y luego vuelve corriendo a contármelo!',
  },
  'Ah, what a whirlwind romance that was! Thanks again for your help, friend.': {
    'pt-BR': 'Ah, que romance avassalador foi aquele! Obrigado novamente pela ajuda, amigo.',
    es: '¡Ah, qué romance tan arrollador fue aquel! Gracias de nuevo por tu ayuda, amigo.',
  },
  'Oh Romeo, Romeo... if only someone in Varrock Square would send word from my true love.': {
    'pt-BR': 'Oh Romeo, Romeo... se ao menos alguém em Varrock Square trouxesse notícias do meu verdadeiro amor.',
    es: 'Oh Romeo, Romeo... si tan solo alguien en Varrock Square trajera noticias de mi verdadero amor.',
  },
  'Romeo sent you?! Oh, thank Saradomin!': {
    'pt-BR': 'Romeo enviou você?! Oh, graças a Saradomin!',
    es: '¡¿Te envió Romeo?! ¡Oh, gracias a Saradomin!',
  },
  'Please take this sealed Message back to Romeo in Varrock Square — and ask Father Lawrence at Varrock Church to help us!': {
    'pt-BR': 'Por favor, leve esta Message lacrada de volta para Romeo em Varrock Square — e peça a Father Lawrence em Varrock Church para nos ajudar!',
    es: '¡Por favor, lleva esta Message sellada de vuelta a Romeo en Varrock Square — y pídele a Father Lawrence en Varrock Church que nos ayude!',
  },
  'Juliet hands you a Message for Romeo. Deliver it to Romeo or consult Father Lawrence at Varrock Church!': {
    'pt-BR': 'Juliet entrega a você uma Message para Romeo. Entregue-a a Romeo ou consulte Father Lawrence em Varrock Church!',
    es: '¡Juliet te entrega una Message para Romeo. Entrégasela a Romeo o consulta a Father Lawrence en Varrock Church!',
  },
  'Lost my letter? Here is another copy — please take it to Romeo!': {
    'pt-BR': 'Perdeu minha carta? Aqui está outra cópia — por favor, leve-a para Romeo!',
    es: '¿Perdiste mi carta? Aquí tienes otra copia — ¡por favor, llévasela a Romeo!',
  },
  'Please speak to Romeo in Varrock Square and Father Lawrence at Varrock Church!': {
    'pt-BR': 'Por favor, fale com Romeo em Varrock Square e com Father Lawrence em Varrock Church!',
    es: '¡Por favor, habla con Romeo en Varrock Square y con Father Lawrence en Varrock Church!',
  },
  '*Juliet rests peacefully under the Cadava sleeping draught...* Hurry back and tell Romeo in Varrock Square!': {
    'pt-BR': '*Juliet descansa tranquilamente sob o efeito da poção de Cadava...* Corra de volta e avise Romeo em Varrock Square!',
    es: '*Juliet descansa plácidamente bajo el efecto de la poción de Cadava...* ¡Vuelve corriendo y avisa a Romeo en Varrock Square!',
  },
  'You brought the Cadava Potion from the Apothecary! *Juliet takes a sip and smiles drowsily.*': {
    'pt-BR': 'Você trouxe a Cadava Potion do Apothecary! *Juliet toma um gole e sorri sonolenta.*',
    es: '¡Trajiste la Cadava Potion del Apothecary! *Juliet bebe un sorbo y sonríe adormilada.*',
  },
  'Quickly — run back to Romeo in Varrock Square and tell him the plan worked!': {
    'pt-BR': 'Rápido — corra de volta para Romeo em Varrock Square e diga a ele que o plano funcionou!',
    es: '¡Rápido — corre de vuelta con Romeo a Varrock Square y dile que el plan funcionó!',
  },
  'Juliet drank the Cadava Potion! Return to Romeo in Varrock Square to finish the quest.': {
    'pt-BR': 'Juliet bebeu a Cadava Potion! Retorne a Romeo em Varrock Square para concluir a missão.',
    es: '¡Juliet bebió la Cadava Potion! Regresa con Romeo en Varrock Square para terminar la misión.',
  },
  'Bring Cadava Berries to the Varrock Apothecary to brew a Cadava Potion, then bring it to me!': {
    'pt-BR': 'Leve Cadava Berries ao Varrock Apothecary para preparar uma Cadava Potion e depois traga-a para mim!',
    es: '¡Lleva Cadava Berries al Varrock Apothecary para preparar una Cadava Potion y luego tráemela!',
  },
  'Thank you for trying to help us, kind adventurer — even if Romeo is rather scatterbrained!': {
    'pt-BR': 'Obrigado por tentar nos ajudar, gentil aventureiro — mesmo que Romeo seja bem avoado!',
    es: '¡Gracias por intentar ayudarnos, amable aventurero — aunque Romeo sea bastante despistado!',
  },
  'Saradomin bless you, child. Welcome to Varrock Church.': {
    'pt-BR': 'Saradomin o abençoe, filho. Bem-vindo a Varrock Church.',
    es: 'Saradomin te bendiga, hijo. Bienvenido a Varrock Church.',
  },
  'Feel free to pray at our altar anytime.': {
    'pt-BR': 'Sinta-se à vontade para rezar em nosso altar quando quiser.',
    es: 'Siéntete libre de rezar en nuestro altar cuando quieras.',
  },
  'Ah, young Romeo and Juliet! I have a brilliant plan to help them escape her stern father!': {
    'pt-BR': 'Ah, os jovens Romeo e Juliet! Tenho um plano brilhante para ajudá-los a escapar do pai severo dela!',
    es: '¡Ah, los jóvenes Romeo y Juliet! ¡Tengo un plan brillante para ayudarles a escapar de su estricto padre!',
  },
  'Take these Cadava Berries from my churchyard hedge to the Varrock Apothecary south-west of the square. He will brew a harmless Cadava sleeping potion for Juliet!': {
    'pt-BR': 'Leve estas Cadava Berries da sebe do adro da igreja até o Varrock Apothecary a sudoeste da praça. Ele preparará uma poção do sono de Cadava inofensiva para Juliet!',
    es: '¡Lleva estas Cadava Berries del seto de la iglesia al Varrock Apothecary al suroeste de la plaza. Él preparará una poción somnífera de Cadava inofensiva para Juliet!',
  },
  'Father Lawrence gives you Cadava Berries. Bring them to the Varrock Apothecary!': {
    'pt-BR': 'Father Lawrence lhe entrega Cadava Berries. Leve-as ao Varrock Apothecary!',
    es: 'Father Lawrence te entrega Cadava Berries. ¡Llévalas al Varrock Apothecary!',
  },
  'Need more Cadava Berries? Here is another fresh sprig — bring them straight to the Varrock Apothecary!': {
    'pt-BR': 'Precisa de mais Cadava Berries? Aqui está outro ramo fresco — leve-as direto para o Varrock Apothecary!',
    es: '¿Necesitas más Cadava Berries? Aquí tienes otra ramita fresca — ¡llévalas directo al Varrock Apothecary!',
  },
  'Bring the Cadava Potion from the Apothecary to Juliet, then inform Romeo in Varrock Square!': {
    'pt-BR': 'Leve a Cadava Potion do Apothecary para Juliet e depois avise Romeo em Varrock Square!',
    es: '¡Lleva la Cadava Potion del Apothecary a Juliet y luego informa a Romeo en Varrock Square!',
  },
  'May Saradomin watch over your travels — and over poor lovesick Romeo!': {
    'pt-BR': 'Que Saradomin proteja suas viagens — e o pobre apaixonado Romeo!',
    es: '¡Que Saradomin vele por tus viajes — y por el pobre enamorado Romeo!',
  },
  'Greetings! I am the Varrock Apothecary — master of potions and herbal draughts.': {
    'pt-BR': 'Saudações! Eu sou o Varrock Apothecary — mestre em poções e elixires herbais.',
    es: '¡Saludos! Soy el Varrock Apothecary — maestro de pociones y brebajes herbales.',
  },
  'Ah, fresh Cadava Berries! Shall I brew a Cadava Potion for Juliet?': {
    'pt-BR': 'Ah, Cadava Berries frescas! Devo preparar uma Cadava Potion para Juliet?',
    es: '¡Ah, Cadava Berries frescas! ¿Preparo una Cadava Potion para Juliet?',
  },
  'Looking for a Cadava Potion for Juliet? Bring Cadava Berries from Father Lawrence (or pay 5 coins for my spare berries)!': {
    'pt-BR': 'Procurando uma Cadava Potion para Juliet? Traga Cadava Berries de Father Lawrence (ou pague 5 moedas pelas minhas frutas extras)!',
    es: '¿Buscas una Cadava Potion para Juliet? ¡Trae Cadava Berries de Father Lawrence (o paga 5 monedas por mis bayas de reserva)!',
  },
  'Yes please! Brew the Cadava Potion.': {
    'pt-BR': 'Sim, por favor! Prepare a Cadava Potion.',
    es: '¡Sí, por favor! Prepara la Cadava Potion.',
  },
  'Buy spare Cadava Berries & brew potion (5 coins).': {
    'pt-BR': 'Comprar Cadava Berries extras e preparar a poção (5 moedas).',
    es: 'Comprar Cadava Berries de reserva y preparar poción (5 monedas).',
  },
  'Browse your Potion Shop instead.': {
    'pt-BR': 'Ver sua loja de poções em vez disso.',
    es: 'Ver tu tienda de pociones en su lugar.',
  },
  'No thanks.': {
    'pt-BR': 'Não, obrigado.',
    es: 'No gracias.',
  },
  'You need either Cadava Berries (from Father Lawrence at Varrock Church) or 5 coins!': {
    'pt-BR': 'Você precisa de Cadava Berries (de Father Lawrence em Varrock Church) ou de 5 moedas!',
    es: '¡Necesitas Cadava Berries (de Father Lawrence en Varrock Church) o 5 monedas!',
  },
  'The Apothecary brews a shimmering Cadava Potion! Deliver it to Juliet upstairs.': {
    'pt-BR': 'O Apothecary prepara uma reluzente Cadava Potion! Entregue-a a Juliet no andar de cima.',
    es: '¡El Apothecary prepara una reluciente Cadava Potion! Entrégasela a Juliet arriba.',
  },
  '*Bubble, fizz!* Here is your Cadava Potion! Bring it straight to Juliet upstairs!': {
    'pt-BR': '*Borbulha, chia!* Aqui está sua Cadava Potion! Leve-a direto para Juliet lá em cima!',
    es: '*¡Burbujas, chisporroteo!* ¡Aquí tienes tu Cadava Potion! ¡Llévasela directo a Juliet arriba!',
  },

  // ============================================================================
  // 8. DEMON SLAYER — Sir Prysin, Captain Rovin, Wizard Traiborn / Kolodion
  // ============================================================================
  'Halt, adventurer! Dark Wizards south of Varrock are attempting to re-summon the ancient demon Delrith!': {
    'pt-BR': 'Alto lá, aventureiro! Dark Wizards ao sul de Varrock estão tentando invocar novamente o antigo demônio Delrith!',
    es: '¡Alto, aventurero! ¡Los Dark Wizards al sur de Varrock están intentando invocar de nuevo al antiguo demonio Delrith!',
  },
  'Only the legendary blade Silverlight can banish him — but I locked it behind three keys that have been scattered!': {
    'pt-BR': 'Somente a lâmina lendária Silverlight pode bani-lo — mas eu a tranquei com três chaves que foram espalhadas!',
    es: '¡Solo la legendaria espada Silverlight puede desterrarlo — pero la encerré tras tres llaves que han sido dispersadas!',
  },
  "I'll recover the three keys and banish Delrith!": {
    'pt-BR': 'Eu recuperarei as três chaves e banirei Delrith!',
    es: '¡Recuperaré las tres llaves y desterraré a Delrith!',
  },
  'Demons sound dangerous, maybe later.': {
    'pt-BR': 'Demônios parecem perigosos, talvez mais tarde.',
    es: 'Los demonios suenan peligrosos, tal vez más tarde.',
  },
  'You have started the quest: Demon Slayer!': {
    'pt-BR': 'Você iniciou a missão: Demon Slayer!',
    es: '¡Has comenzado la misión: Demon Slayer!',
  },
  'Thank Saradomin! You must gather all 3 Silverlight Keys:': {
    'pt-BR': 'Graças a Saradomin! Você precisa reunir todas as 3 Silverlight Keys:',
    es: '¡Gracias a Saradomin! Debes reunir las 3 Silverlight Keys:',
  },
  "1) My key fell down the Palace drain — bring me a Bucket of Water (or flush Varrock Sewers Manhole) to wash it loose! 2) Captain Rovin upstairs holds the second. 3) Wizard Traiborn on Floor 1 of Wizards' Tower holds the third!": {
    'pt-BR': "1) Minha chave caiu no ralo do palácio — traga-me um Bucket of Water (ou enxágue o Varrock Sewers Manhole) para soltá-la! 2) Captain Rovin no andar de cima guarda a segunda. 3) Wizard Traiborn no 1º andar da Wizards' Tower guarda a terceira!",
    es: "¡1) Mi llave cayó por el desagüe del palacio — tráeme un Bucket of Water (o vierte agua en Varrock Sewers Manhole) para despegarla! 2) Captain Rovin en el piso de arriba guarda la segunda. 3) ¡Wizard Traiborn en el piso 1 de Wizards' Tower guarda la tercera!",
  },
  'May Saradomin protect Varrock if no hero steps forward...': {
    'pt-BR': 'Que Saradomin proteja Varrock se nenhum herói se apresentar...',
    es: 'Que Saradomin proteja a Varrock si ningún héroe da un paso al frente...',
  },
  'Incredible! You recovered all three Silverlight Keys!': {
    'pt-BR': 'Incrível! Você recuperou todas as três Silverlight Keys!',
    es: '¡Increíble! ¡Recuperaste las tres Silverlight Keys!',
  },
  '*Sir Prysin unlocks the royal reliquary and draws a gleaming silver blade.*': {
    'pt-BR': '*Sir Prysin destranca o relicário real e saca uma lâmina prateada reluzente.*',
    es: '*Sir Prysin abre el relicario real y desenvaina una reluciente hoja plateada.*',
  },
  "Take Silverlight! March south of Varrock to the Dark Wizards' Stone Circle, wield Silverlight, and banish Delrith!": {
    'pt-BR': "Pegue Silverlight! Marche ao sul de Varrock até o Dark Wizards' Stone Circle, empunhe Silverlight e bana Delrith!",
    es: "¡Toma Silverlight! ¡Marcha al sur de Varrock hasta el Dark Wizards' Stone Circle, empuña Silverlight y destierra a Delrith!",
  },
  "Sir Prysin unlocks Silverlight! Head south of Varrock to the Dark Wizards' Stone Circle to banish Delrith!": {
    'pt-BR': "Sir Prysin destranca Silverlight! Siga ao sul de Varrock até o Dark Wizards' Stone Circle para banir Delrith!",
    es: "¡Sir Prysin libera Silverlight! ¡Dirígete al sur de Varrock hasta el Dark Wizards' Stone Circle para desterrar a Delrith!",
  },
  'Aha! You brought a Bucket of Water! Shall we pour it straight down the Varrock Palace drain to wash my key loose?': {
    'pt-BR': 'Ahá! Você trouxe um Bucket of Water! Vamos despejá-lo direto no ralo de Varrock Palace para soltar minha chave?',
    es: '¡Ajá! ¡Trajiste un Bucket of Water! ¿Lo vertemos directo por el desagüe de Varrock Palace para despegar mi llave?',
  },
  'Pour the Bucket of Water down the Palace drain!': {
    'pt-BR': 'Despejar o Bucket of Water no ralo do palácio!',
    es: '¡Verter el Bucket of Water por el desagüe del palacio!',
  },
  'Remind me which keys I still need.': {
    'pt-BR': 'Lembre-me de quais chaves ainda preciso.',
    es: 'Recuérdame qué llaves necesito todavía.',
  },
  "You flush the Palace drain and recover Sir Prysin's Silverlight Key!": {
    'pt-BR': 'Você enxágua o ralo do palácio e recupera a Silverlight Key de Sir Prysin!',
    es: '¡Limpias el desagüe del palacio y recuperas la Silverlight Key de Sir Prysin!',
  },
  "Splendid! That washed my key straight out of the grate! Bring me all 3 keys once you have Captain Rovin's and Wizard Traiborn's keys too.": {
    'pt-BR': 'Esplêndido! Isso soltou minha chave direto da grade! Traga-me todas as 3 chaves assim que tiver as de Captain Rovin e Wizard Traiborn também.',
    es: '¡Espléndido! ¡Eso sacó mi llave directo de la rejilla! Tráeme las 3 llaves en cuanto tengas también las de Captain Rovin y Wizard Traiborn.',
  },
  'How goes the hunt for the three Silverlight Keys?': {
    'pt-BR': 'Como vai a busca pelas três Silverlight Keys?',
    es: '¿Cómo va la búsqueda de las tres Silverlight Keys?',
  },
  "Lost Silverlight?! Quickly, take this spare blessed blade — march south to the Dark Wizards' Stone Circle and banish Delrith!": {
    'pt-BR': "Perdeu Silverlight?! Rápido, pegue esta lâmina abençoada sobressalente — marche ao sul até o Dark Wizards' Stone Circle e bana Delrith!",
    es: "¡¿Perdiste Silverlight?! ¡Rápido, toma esta espada bendita de repuesto — marcha al sur hacia el Dark Wizards' Stone Circle y destierra a Delrith!",
  },
  "Wield Silverlight and enter the Dark Wizards' Stone Circle just south of Varrock Square to confront and banish Delrith!": {
    'pt-BR': "Empunhe Silverlight e entre no Dark Wizards' Stone Circle logo ao sul de Varrock Square para confrontar e banir Delrith!",
    es: "¡Empuña Silverlight y entra en el Dark Wizards' Stone Circle justo al sur de Varrock Square para enfrentar y desterrar a Delrith!",
  },
  'Hero of Varrock! Misplaced your Silverlight? Take a fresh forging from the Palace vault!': {
    'pt-BR': 'Herói de Varrock! Perdeu sua Silverlight? Pegue uma recém-forjada do cofre do palácio!',
    es: '¡Héroe de Varrock! ¿Extraviaste tu Silverlight? ¡Toma una recién forjada de la bóveda del palacio!',
  },
  'Varrock owes you a debt of eternal gratitude for banishing Delrith! Wield Silverlight with pride.': {
    'pt-BR': 'Varrock tem uma dívida de eterna gratidão com você por banir Delrith! Empunhe Silverlight com orgulho.',
    es: '¡Varrock te debe gratitud eterna por desterrar a Delrith! Empuña Silverlight con orgullo.',
  },
  'I am Captain Rovin of the Varrock Palace Guard. Move along, citizen — I have important duties.': {
    'pt-BR': 'Eu sou Captain Rovin da guarda de Varrock Palace. Circulando, cidadão — tenho deveres importantes.',
    es: 'Soy Captain Rovin de la guardia de Varrock Palace. Sigue adelante, ciudadano — tengo deberes importantes.',
  },
  'I already entrusted my Silverlight key to you. Hurry back to Sir Prysin!': {
    'pt-BR': 'Eu já confiei minha Silverlight Key a você. Volte depressa para Sir Prysin!',
    es: 'Ya te confié mi Silverlight Key. ¡Vuelve rápido con Sir Prysin!',
  },
  'What?! The Dark Wizards are summoning Delrith again, and Sir Prysin sent you for my Silverlight key?!': {
    'pt-BR': 'O quê?! Os Dark Wizards estão invocando Delrith de novo, e Sir Prysin mandou você buscar minha Silverlight Key?!',
    es: '¡¿Qué?! ¡¿Los Dark Wizards están invocando a Delrith de nuevo, y Sir Prysin te envió por mi Silverlight Key?!',
  },
  'Very well — Varrock is in grave danger. Take my key and stop that demon!': {
    'pt-BR': 'Muito bem — Varrock está em grave perigo. Pegue minha chave e detenha aquele demônio!',
    es: 'Muy bien — Varrock corre un grave peligro. ¡Toma mi llave y detén a ese demonio!',
  },
  'Captain Rovin hands you his Silverlight Key!': {
    'pt-BR': 'Captain Rovin lhe entrega a Silverlight Key dele!',
    es: '¡Captain Rovin te entrega su Silverlight Key!',
  },
  'Fine work defending Varrock, soldier!': {
    'pt-BR': 'Belo trabalho defendendo Varrock, soldado!',
    es: '¡Buen trabajo defendiendo Varrock, soldado!',
  },
  'Welcome to the Mage Bank sanctuary beneath the deep Wilderness! You are completely safe from PKers inside this cavern.': {
    'pt-BR': 'Bem-vindo ao santuário de Mage Bank sob a Wilderness profunda! Você está totalmente seguro contra PKers dentro desta caverna.',
    es: '¡Bienvenido al santuario de Mage Bank bajo lo profundo de Wilderness! Estás completamente a salvo de PKers dentro de esta caverna.',
  },
  'Step into the sparkling blue pool to the north-east to visit the Chamber of the Three Gods and pray for a Saradomin, Guthix, or Zamorak Cape!': {
    'pt-BR': 'Entre na piscina azul cintilante a nordeste para visitar a Chamber of the Three Gods e rezar por uma Saradomin Cape, Guthix Cape ou Zamorak Cape!',
    es: '¡Sumérgete en el estanque azul brillante al noreste para visitar la Chamber of the Three Gods y rezar por una Saradomin Cape, Guthix Cape o Zamorak Cape!',
  },
  'Banker Gundai guards your vault to the west, and Lundail sells battle runes just south of here.': {
    'pt-BR': 'Banker Gundai protege seu cofre a oeste, e Lundail vende runas de batalha logo ao sul daqui.',
    es: 'Banker Gundai custodia tu bóveda al oeste, y Lundail vende runas de batalla justo al sur de aquí.',
  },
  'Have you seen any Thingummywuts around here? No? Pity!': {
    'pt-BR': 'Você viu algum Thingummywut por aqui? Não? Que pena!',
    es: '¿Has visto algún Thingummywut por aquí? ¿No? ¡Qué lástima!',
  },
  'You already have my Silverlight Key! Hurry back to Sir Prysin in Varrock Palace!': {
    'pt-BR': 'Você já tem a minha Silverlight Key! Volte depressa para Sir Prysin em Varrock Palace!',
    es: '¡Ya tienes mi Silverlight Key! ¡Vuelve rápido con Sir Prysin a Varrock Palace!',
  },
  'Wait, not right now.': {
    'pt-BR': 'Espere, agora não.',
    es: 'Espera, ahora no.',
  },
  'Wizard Traiborn chants a bizarre spell and conjures his Silverlight Key!': {
    'pt-BR': 'Wizard Traiborn entoa um feitiço bizarro e conjura sua Silverlight Key!',
    es: '¡Wizard Traiborn recita un hechizo estrafalario y conjura su Silverlight Key!',
  },
  'Marrentill, Snaggletooth, THINGUMMYWUT! *POOF!*': {
    'pt-BR': 'Marrentill, Snaggletooth, THINGUMMYWUT! *PUF!*',
    es: '¡Marrentill, Snaggletooth, THINGUMMYWUT! *¡PUF!*',
  },
  'Here is my Silverlight Key! Return all three keys to Sir Prysin at Varrock Palace!': {
    'pt-BR': 'Aqui está minha Silverlight Key! Leve todas as três chaves de volta para Sir Prysin em Varrock Palace!',
    es: '¡Aquí tienes mi Silverlight Key! ¡Devuelve las tres llaves a Sir Prysin en Varrock Palace!',
  },
  "(Bank notes won't work — bring unnoted regular Bones from Goblins, Cows, Chickens, Men, Skeletons, or Zombies!)": {
    'pt-BR': '(Notas de banco não funcionam — traga Bones comuns não em nota de Goblins, Cows, Chickens, Men, Skeletons ou Zombies!)',
    es: '(¡Los billetes de banco no sirven — trae Bones normales sin nota de Goblins, Cows, Chickens, Men, Skeletons o Zombies!)',
  },
  'Marvellous job banishing that horrid demon, adventurer!': {
    'pt-BR': 'Trabalho maravilhoso banindo aquele demônio horrível, aventureiro!',
    es: '¡Maravilloso trabajo desterrando a ese horrible demonio, aventurero!',
  },

  // ============================================================================
  // 9. DRAGON SLAYER — Guildmaster, Oziach, Oracle, Wormbrain, Captain Ned
  // ============================================================================
  "Welcome to the Champions' Guild, adventurer!": {
    'pt-BR': "Bem-vindo à Champions' Guild, aventureiro!",
    es: "¡Bienvenido a Champions' Guild, aventurero!",
  },
  'Only those who conquer the legendary Dragon Slayer trial may wear the mighty Rune Platebody and Green Dragonhide Body.': {
    'pt-BR': 'Somente aqueles que vencerem a lendária provação de Dragon Slayer podem vestir a poderosa Rune Platebody e a Green Dragonhide Body.',
    es: 'Solo quienes superen la legendaria prueba de Dragon Slayer pueden equipar la poderosa Rune Platebody y la Green Dragonhide Body.',
  },
  'Can I undertake the Dragon Slayer quest?': {
    'pt-BR': 'Posso aceitar a missão Dragon Slayer?',
    es: '¿Puedo emprender la misión Dragon Slayer?',
  },
  "Browse the Champions' Guild Shop.": {
    'pt-BR': "Ver a Champions' Guild Shop.",
    es: "Explorar la Champions' Guild Shop.",
  },
  'Maybe later.': {
    'pt-BR': 'Talvez mais tarde.',
    es: 'Quizás más tarde.',
  },
  'You have started the quest: Dragon Slayer!': {
    'pt-BR': 'Você iniciou a missão: Dragon Slayer!',
    es: '¡Has comenzado la misión: Dragon Slayer!',
  },
  'Brave spirit! Travel north-west to Edgeville and speak with Oziach in his hut west of Edgeville Bank.': {
    'pt-BR': 'Espírito corajoso! Viaje a noroeste para Edgeville e fale com Oziach em sua cabana a oeste de Edgeville Bank.',
    es: '¡Espíritu valiente! Viaja al noroeste hacia Edgeville y habla con Oziach en su cabaña al oeste de Edgeville Bank.',
  },
  'He alone decides who is worthy to wear a Rune Platebody!': {
    'pt-BR': 'Só ele decide quem é digno de vestir uma Rune Platebody!',
    es: '¡Solo él decide quién es digno de vestir una Rune Platebody!',
  },
  'Speak to Oziach in his hut west of Edgeville to receive your dragon-slaying challenge!': {
    'pt-BR': 'Fale com Oziach em sua cabana a oeste de Edgeville para receber seu desafio de caça ao dragão!',
    es: '¡Habla con Oziach en su cabaña al oeste de Edgeville para recibir tu desafío matadragones!',
  },
  "Gather the 3 Crandor Map fragments (Melzar's Maze undead, Ice Mountain Oracle, Wormbrain in Port Sarim Jail), combine them, and get an Anti-dragon shield from Duke Horacio!": {
    'pt-BR': "Reúna os 3 fragmentos do Crandor Map (mortos-vivos de Melzar's Maze, Oracle de Ice Mountain e Wormbrain na Port Sarim Jail), combine-os e consiga um Anti-dragon shield com Duke Horacio!",
    es: "¡Reúne los 3 fragmentos del Crandor Map (no-muertos de Melzar's Maze, Oracle de Ice Mountain y Wormbrain en Port Sarim Jail), combínalos y consigue un Anti-dragon shield de Duke Horacio!",
  },
  'Bring your Crandor Map plus 3 Planks & 90 Steel Nails (sold by Brian in Port Sarim!) to Captain Ned in Draynor Village.': {
    'pt-BR': 'Leve seu Crandor Map mais 3 Planks e 90 Steel Nails (vendidos por Brian em Port Sarim!) para Captain Ned em Draynor Village.',
    es: 'Lleva tu Crandor Map más 3 Planks y 90 Steel Nails (¡vendidos por Brian en Port Sarim!) a Captain Ned en Draynor Village.',
  },
  'Sail to Crandor Island with Captain Ned (or board the Lady Lumbridge at Port Sarim), wear your Anti-dragon shield, slay Elvarg, and report back to Oziach!': {
    'pt-BR': 'Navegue para Crandor Island com Captain Ned (ou embarque no Lady Lumbridge em Port Sarim), equipe seu Anti-dragon shield, mate Elvarg e reporte a Oziach!',
    es: '¡Navega a Crandor Island con Captain Ned (o aborda el Lady Lumbridge en Port Sarim), equipa tu Anti-dragon shield, derrota a Elvarg e informa a Oziach!',
  },
  "Hail, Dragon Slayer! You have earned the eternal honour of the Champions' Guild!": {
    'pt-BR': "Salve, matador de dragões! Você conquistou a honra eterna da Champions' Guild!",
    es: "¡Salve, matadragones! ¡Te has ganado el honor eterno de Champions' Guild!",
  },
  'Farewell.': {
    'pt-BR': 'Adeus.',
    es: 'Adiós.',
  },
  "Aye, I am Oziach! Only true heroes who prove themselves to the Champions' Guild may earn the right to buy my Rune Platebodies!": {
    'pt-BR': "Sim, eu sou Oziach! Somente verdadeiros heróis que provarem seu valor na Champions' Guild conquistam o direito de comprar minhas Rune Platebodies!",
    es: "¡Sí, soy Oziach! ¡Solo los verdaderos héroes que demuestren su valía en Champions' Guild se ganan el derecho de comprar mis Rune Platebodies!",
  },
  'See what you have for sale.': {
    'pt-BR': 'Ver o que você tem à venda.',
    es: 'Ver qué tienes a la venta.',
  },
  "I will visit the Champions' Guild south of Varrock.": {
    'pt-BR': "Vou visitar a Champions' Guild ao sul de Varrock.",
    es: "Visitaré Champions' Guild al sur de Varrock.",
  },
  'So the Guildmaster thinks you are worthy to wear a Rune Platebody, eh? HA!': {
    'pt-BR': 'Então o Guildmaster acha que você é digno de vestir uma Rune Platebody, hein? HÁ!',
    es: '¿Así que el Guildmaster cree que eres digno de vestir una Rune Platebody, eh? ¡JA!',
  },
  'Prove it! Travel to volcanic Crandor Island and slay the fearsome emerald dragon Elvarg!': {
    'pt-BR': 'Prove! Viaje até a vulcânica Crandor Island e mate o temível dragão esmeralda Elvarg!',
    es: '¡Demuéstralo! ¡Viaja a la volcánica Crandor Island y derrota al temible dragón esmeralda Elvarg!',
  },
  'I accept! Tell me how to reach Crandor Island!': {
    'pt-BR': 'Eu aceito! Diga-me como chegar a Crandor Island!',
    es: '¡Acepto! ¡Dime cómo llegar a Crandor Island!',
  },
  'Browse your shop.': {
    'pt-BR': 'Ver sua loja.',
    es: 'Explorar tu tienda.',
  },
  'Oziach challenged you to slay Elvarg on Crandor Island! Gather 3 Crandor Map parts & an Anti-dragon shield from Duke Horacio.': {
    'pt-BR': 'Oziach desafiou você a matar Elvarg em Crandor Island! Reúna as 3 partes do Crandor Map e um Anti-dragon shield com Duke Horacio.',
    es: '¡Oziach te desafió a derrotar a Elvarg en Crandor Island! Reúne 3 partes del Crandor Map y un Anti-dragon shield de Duke Horacio.',
  },
  "First, ask Duke Horacio in Lumbridge Castle for an Anti-dragon shield — without it Elvarg's dragonfire will incinerate you!": {
    'pt-BR': 'Primeiro, peça a Duke Horacio em Lumbridge Castle um Anti-dragon shield — sem ele, o fogo de dragão de Elvarg vai incinerar você!',
    es: '¡Primero, pídele a Duke Horacio en Lumbridge Castle un Anti-dragon shield — sin él, el fuego de dragón de Elvarg te incinerará!',
  },
  "Next, gather all 3 Crandor Map pieces: from Melzar's Maze undead (west of Rimmington), the Oracle atop Ice Mountain, and Wormbrain in Port Sarim Jail — then hire Ned in Draynor to sail you to Crandor!": {
    'pt-BR': "Depois, reúna os 3 pedaços do Crandor Map: com os mortos-vivos de Melzar's Maze (a oeste de Rimmington), a Oracle no topo de Ice Mountain e Wormbrain na Port Sarim Jail — depois contrate Ned em Draynor para levá-lo de navio a Crandor!",
    es: "¡Luego, reúne las 3 piezas del Crandor Map: de los no-muertos de Melzar's Maze (al oeste de Rimmington), la Oracle en la cima de Ice Mountain y Wormbrain en Port Sarim Jail — luego contrata a Ned en Draynor para que te lleve en barco a Crandor!",
  },
  "By Guthix's beard — you actually slew Elvarg the Dragon of Crandor?!": {
    'pt-BR': 'Pelas barbas de Guthix — você realmente matou Elvarg, o dragão de Crandor?!',
    es: '¡¿Por las barbas de Guthix — de verdad mataste a Elvarg, el dragón de Crandor?!',
  },
  'You are a true legend of Gielinor! From this day forth you have earned the right to wear the Rune Platebody and Green Dragonhide Body!': {
    'pt-BR': 'Você é uma verdadeira lenda de Gielinor! A partir de hoje você conquistou o direito de vestir a Rune Platebody e a Green Dragonhide Body!',
    es: '¡Eres una verdadera leyenda de Gielinor! ¡Desde hoy te has ganado el derecho de equipar la Rune Platebody y la Green Dragonhide Body!',
  },
  'Still hunting the Crandor Map and repairing your ship? Come back once you have slain Elvarg on Crandor Island!': {
    'pt-BR': 'Ainda caçando o Crandor Map e consertando seu navio? Volte depois de matar Elvarg em Crandor Island!',
    es: '¿Aún buscando el Crandor Map y reparando tu barco? ¡Vuelve cuando hayas derrotado a Elvarg en Crandor Island!',
  },
  'Sail to Crandor Island with Captain Ned (or via the Lady Lumbridge at Port Sarim Docks), equip your Anti-dragon shield, and slay Elvarg!': {
    'pt-BR': 'Navegue até Crandor Island com Captain Ned (ou pelo Lady Lumbridge em Port Sarim Docks), equipe seu Anti-dragon shield e mate Elvarg!',
    es: '¡Navega a Crandor Island con Captain Ned (o a bordo del Lady Lumbridge en Port Sarim Docks), equipa tu Anti-dragon shield y derrota a Elvarg!',
  },
  'I will return victorious!': {
    'pt-BR': 'Eu voltarei vitorioso!',
    es: '¡Regresaré victorioso!',
  },
  'Hail, Dragon Slayer! My finest Rune Platebodies and dragon gear are always open to you.': {
    'pt-BR': 'Salve, matador de dragões! Minhas melhores Rune Platebodies e equipamentos dracônicos estão sempre à sua disposição.',
    es: '¡Salve, matadragones! Mis mejores Rune Platebodies y equipo dracónico siempre estarán a tu disposición.',
  },
  "Open Oziach's Rune Platebody Shop.": {
    'pt-BR': 'Abrir a loja de Rune Platebody de Oziach.',
    es: 'Abrir la tienda de Rune Platebody de Oziach.',
  },
  'Farewell, Oziach.': {
    'pt-BR': 'Adeus, Oziach.',
    es: 'Adiós, Oziach.',
  },
  'The icy winds of the mountain foretold your arrival, seeker of Crandor...': {
    'pt-BR': 'Os ventos gelados da montanha previram sua chegada, buscador de Crandor...',
    es: 'Los vientos helados de la montaña predijeron tu llegada, buscador de Crandor...',
  },
  '"The map of Thalzar sleeps behind the frost, revealed to one who dares confront the emerald flame." Take this Crandor Map fragment!': {
    'pt-BR': '"O mapa de Thalzar dorme sob a geada, revelado àquele que ousa enfrentar a chama esmeralda." Pegue este fragmento do Crandor Map!',
    es: '"El mapa de Thalzar duerme tras la escarcha, revelado a quien se atreve a enfrentar la llama esmeralda." ¡Toma este fragmento del Crandor Map!',
  },
  "The Oracle bestows Thalzar's Crandor Map fragment upon you!": {
    'pt-BR': 'A Oracle concede a você o fragmento do Crandor Map de Thalzar!',
    es: '¡La Oracle te concede el fragmento del Crandor Map de Thalzar!',
  },
  'Beware the frozen summit and the emerald wyrm of Crandor. Fortune favours the prepared adventurer.': {
    'pt-BR': 'Cuidado com o cume congelado e o dragão esmeralda de Crandor. A sorte favorece o aventureiro preparado.',
    es: 'Cuidado con la cumbre helada y la sierpe esmeralda de Crandor. La fortuna favorece al aventurero preparado.',
  },
  "Hehehe! Human want Wormbrain's shiny Crandor map scrap?!": {
    'pt-BR': 'Hehehe! Humano quer pedaço brilhante do Crandor Map de Wormbrain?!',
    es: '¡Jejeje! ¡¿Humano quiere trozo brillante del Crandor Map de Wormbrain?!',
  },
  'Pay Wormbrain 10,000 shiny coins — or defeat me from outside the bars and Telekinetic Grab it!': {
    'pt-BR': 'Pague 10.000 moedas brilhantes para Wormbrain — ou me derrote de fora das grades e use Telekinetic Grab!',
    es: '¡Paga a Wormbrain 10.000 monedas brillantes — o derrótame desde fuera de las rejas y usa Telekinetic Grab!',
  },
  'Pay Wormbrain 10,000 coins for the Crandor map part.': {
    'pt-BR': 'Pagar 10.000 moedas a Wormbrain pela parte do Crandor Map.',
    es: 'Pagar 10.000 monedas a Wormbrain por la parte del Crandor Map.',
  },
  'Forget it, I will take it by force or come back later.': {
    'pt-BR': 'Esqueça, eu pego à força ou volto mais tarde.',
    es: 'Olvídalo, lo tomaré por la fuerza o volveré más tarde.',
  },
  'Hahaha! No 10,000 coins, no map piece!': {
    'pt-BR': 'Hahaha! Sem 10.000 moedas, sem pedaço de mapa!',
    es: '¡Jajaja! ¡Sin 10.000 monedas, no hay trozo de mapa!',
  },
  "You pay Wormbrain 10,000 coins and claim Lozar's Crandor Map fragment!": {
    'pt-BR': 'Você paga 10.000 moedas a Wormbrain e obtém o fragmento do Crandor Map de Lozar!',
    es: '¡Pagas 10.000 monedas a Wormbrain y reclamas el fragmento del Crandor Map de Lozar!',
  },
  'Hehehe! Pleasure doing business, human!': {
    'pt-BR': 'Hehehe! Prazer fazer negócios, humano!',
    es: '¡Jejeje! ¡Un placer hacer negocios, humano!',
  },
  'Wormbrain stuck in Port Sarim Jail...': {
    'pt-BR': 'Wormbrain preso em Port Sarim Jail...',
    es: 'Wormbrain atrapado en Port Sarim Jail...',
  },
  'Ahoy, Dragon Slayer! The Lady Lumbridge is seaworthy and ready to sail straight to Crandor Island!': {
    'pt-BR': 'Ahoy, matador de dragões! O Lady Lumbridge está pronto para navegar direto para Crandor Island!',
    es: '¡Ahoy, matadragones! ¡El Lady Lumbridge está listo para zarpar directo hacia Crandor Island!',
  },
  'Shall I take the helm and cast off now?': {
    'pt-BR': 'Devo assumir o leme e zarpar agora?',
    es: '¿Tomo el timón y zarpamos ahora?',
  },
  'Aye Captain Ned — sail to Crandor Island!': {
    'pt-BR': 'Sim, Captain Ned — veleje para Crandor Island!',
    es: '¡Sí, Captain Ned — zarpa hacia Crandor Island!',
  },
  'Actually, can you make me a wig? (Prince Ali Rescue)': {
    'pt-BR': 'Na verdade, você pode fazer uma peruca para mim? (Prince Ali Rescue)',
    es: 'En realidad, ¿puedes hacerme una peluca? (Prince Ali Rescue)',
  },
  'Not just yet.': {
    'pt-BR': 'Ainda não.',
    es: 'Todavía no.',
  },
  'Captain Ned steers the Lady Lumbridge across the rocky shoals to Crandor Island!': {
    'pt-BR': 'Captain Ned guia o Lady Lumbridge pelos recifes rochosos até Crandor Island!',
    es: '¡Captain Ned dirige el Lady Lumbridge a través de los arrecifes rocosos hasta Crandor Island!',
  },
  'Ahoy! Looking to sail the Lady Lumbridge to Crandor Island? We need the complete Crandor Map first!': {
    'pt-BR': 'Ahoy! Quer navegar no Lady Lumbridge até Crandor Island? Precisamos do Crandor Map completo primeiro!',
    es: '¡Ahoy! ¿Quieres navegar en el Lady Lumbridge hasta Crandor Island? ¡Primero necesitamos el Crandor Map completo!',
  },
  "Gather all 3 map fragments (Melzar's Maze undead, Ice Mountain Oracle, and Wormbrain in Port Sarim Jail), plus 3 Planks & 90 Steel Nails (from Brian in Port Sarim)!": {
    'pt-BR': "Reúna os 3 fragmentos do mapa (mortos-vivos de Melzar's Maze, Oracle de Ice Mountain e Wormbrain em Port Sarim Jail), além de 3 Planks e 90 Steel Nails (com Brian em Port Sarim)!",
    es: "¡Reúne los 3 fragmentos del mapa (no-muertos de Melzar's Maze, Oracle de Ice Mountain y Wormbrain en Port Sarim Jail), más 3 Planks y 90 Steel Nails (de Brian en Port Sarim)!",
  },
  'Can you spin a Blonde Wig for Prince Ali Rescue?': {
    'pt-BR': 'Você pode fiar uma Blonde Wig para Prince Ali Rescue?',
    es: '¿Puedes tejer una Blonde Wig para Prince Ali Rescue?',
  },
  'I will find the map fragments first.': {
    'pt-BR': 'Vou encontrar os fragmentos do mapa primeiro.',
    es: 'Encontraré los fragmentos del mapa primero.',
  },
  'Blimey — you found the Crandor Map! All we need now is to patch the hull of the Lady Lumbridge with 3 Planks and 90 Steel Nails (or 2,000 coins for me to buy shipyard timber)!': {
    'pt-BR': 'Caramba — você encontrou o Crandor Map! Tudo o que precisamos agora é remendar o casco do Lady Lumbridge com 3 Planks e 90 Steel Nails (ou 2.000 moedas para eu comprar madeira no estaleiro)!',
    es: '¡Caramba — encontraste el Crandor Map! ¡Ahora solo falta remendar el casco del Lady Lumbridge con 3 Planks y 90 Steel Nails (o 2.000 monedas para que compre madera del astillero)!',
  },
  'Hand over Crandor Map, 3 Planks & 90 Steel Nails!': {
    'pt-BR': 'Entregar Crandor Map, 3 Planks e 90 Steel Nails!',
    es: '¡Entregar Crandor Map, 3 Planks y 90 Steel Nails!',
  },
  'Hand over Crandor Map & pay 2,000 coins for repairs.': {
    'pt-BR': 'Entregar Crandor Map e pagar 2.000 moedas pelos reparos.',
    es: 'Entregar Crandor Map y pagar 2.000 monedas por las reparaciones.',
  },
  'Actually, can you make a Blonde Wig? (Prince Ali Rescue)': {
    'pt-BR': 'Na verdade, você pode fazer uma Blonde Wig? (Prince Ali Rescue)',
    es: 'En realidad, ¿puedes hacer una Blonde Wig? (Prince Ali Rescue)',
  },
  'I will get the planks & steel nails from Brian in Port Sarim.': {
    'pt-BR': 'Vou pegar as Planks e os Steel Nails com Brian em Port Sarim.',
    es: 'Conseguiré las Planks y los Steel Nails con Brian en Port Sarim.',
  },
  'Captain Ned repairs the Lady Lumbridge! Talk to Ned (or board the ship at Port Sarim) to sail to Crandor Island!': {
    'pt-BR': 'Captain Ned conserta o Lady Lumbridge! Fale com Ned (ou embarque no navio em Port Sarim) para velejar até Crandor Island!',
    es: '¡Captain Ned repara el Lady Lumbridge! ¡Habla con Ned (o aborda el barco en Port Sarim) para zarpar a Crandor Island!',
  },
  'The Lady Lumbridge is patched and ready! Make sure your Anti-dragon shield is equipped — shall we set sail for Crandor Island right now?': {
    'pt-BR': 'O Lady Lumbridge está remendado e pronto! Certifique-se de equipar seu Anti-dragon shield — vamos zarpar para Crandor Island agora mesmo?',
    es: '¡El Lady Lumbridge está reparado y listo! Asegúrate de llevar equipado tu Anti-dragon shield — ¿zarpamos hacia Crandor Island ahora mismo?',
  },
  'Set sail for Crandor Island!': {
    'pt-BR': 'Zarpar para Crandor Island!',
    es: '¡Zarpar hacia Crandor Island!',
  },
  'Give me a moment to prepare.': {
    'pt-BR': 'Dê-me um momento para me preparar.',
    es: 'Dame un momento para prepararme.',
  },
  'You land on the volcanic shores of Crandor Island! Elvarg lurks to the west!': {
    'pt-BR': 'Você desembarca nas praias vulcânicas de Crandor Island! Elvarg espreita a oeste!',
    es: '¡Desembarcas en las costas volcánicas de Crandor Island! ¡Elvarg acecha al oeste!',
  },
  'Ahoy there! I am old Captain Ned of Draynor Village. Speak to the Guildmaster south of Varrock if you are looking for high-seas dragon adventure!': {
    'pt-BR': 'Ahoy! Eu sou o velho Captain Ned de Draynor Village. Fale com o Guildmaster ao sul de Varrock se estiver procurando uma aventura contra dragões em alto-mar!',
    es: '¡Ahoy! Soy el viejo Captain Ned de Draynor Village. ¡Habla con el Guildmaster al sur de Varrock si buscas una aventura contra dragones en alta mar!',
  },

  // ============================================================================
  // 10. IMP CATCHER — Wizard Mizgog
  // ============================================================================
  'Oh dear, oh dear! Mischievous little Imps stole my four prized magical beads!': {
    'pt-BR': 'Oh céus, oh céus! Pequenos Imps travessos roubaram minhas quatro preciosas contas mágicas!',
    es: '¡Oh cielos, oh cielos! ¡Pequeños Imps traviesos robaron mis cuatro preciadas cuentas mágicas!',
  },
  'Would you be willing to hunt down those Imps and recover my Red, Yellow, Black, and White beads?': {
    'pt-BR': 'Você estaria disposto a caçar esses Imps e recuperar minha Red bead, Yellow bead, Black bead e White bead?',
    es: '¿Estarías dispuesto a cazar a esos Imps y recuperar mi Red bead, Yellow bead, Black bead y White bead?',
  },
  'Give me a quest — I will find your 4 beads!': {
    'pt-BR': 'Dê-me uma missão — eu encontrarei suas 4 contas!',
    es: 'Dame una misión — ¡encontraré tus 4 cuentas!',
  },
  'Sorry Wizard, I am busy.': {
    'pt-BR': 'Desculpe, mago, estou ocupado.',
    es: 'Lo siento, mago, estoy ocupado.',
  },
  'You have started the quest: Imp Catcher!': {
    'pt-BR': 'Você iniciou a missão: Imp Catcher!',
    es: '¡Has comenzado la misión: Imp Catcher!',
  },
  'Splendid! Imps roam around Lumbridge, Falador South, Rimmington, Karamja, and south of Varrock.': {
    'pt-BR': 'Esplêndido! Os Imps vagam por Lumbridge, Falador South, Rimmington, Karamja e ao sul de Varrock.',
    es: '¡Espléndido! Los Imps deambulan por Lumbridge, Falador South, Rimmington, Karamja y al sur de Varrock.',
  },
  'Bring me 1 Red bead, 1 Yellow bead, 1 Black bead, and 1 White bead and I will reward you with my Amulet of Accuracy!': {
    'pt-BR': 'Traga-me 1 Red bead, 1 Yellow bead, 1 Black bead e 1 White bead, e eu o recompensarei com meu Amulet of Accuracy!',
    es: '¡Tráeme 1 Red bead, 1 Yellow bead, 1 Black bead y 1 White bead, y te recompensaré con mi Amulet of Accuracy!',
  },
  'Sigh... those wretched Imps will probably swallow them!': {
    'pt-BR': 'Suspiro... aqueles Imps malditos provavelmente vão engoli-las!',
    es: 'Suspiro... ¡esos malditos Imps probablemente se las tragarán!',
  },
  'By Saradomin — all four of my magical beads: Red, Yellow, Black, and White!': {
    'pt-BR': 'Por Saradomin — todas as quatro contas mágicas: Red bead, Yellow bead, Black bead e White bead!',
    es: '¡Por Saradomin — mis cuatro cuentas mágicas: Red bead, Yellow bead, Black bead y White bead!',
  },
  'Please accept this Amulet of Accuracy and a lesson in the arcane arts!': {
    'pt-BR': 'Por favor, aceite este Amulet of Accuracy e uma lição nas artes arcanas!',
    es: '¡Por favor, acepta este Amulet of Accuracy y una lección en las artes arcanas!',
  },
  'Thank you again for recovering my magical beads! May the Amulet of Accuracy guide your strikes!': {
    'pt-BR': 'Obrigado novamente por recuperar minhas contas mágicas! Que o Amulet of Accuracy guie seus golpes!',
    es: '¡Gracias de nuevo por recuperar mis cuentas mágicas! ¡Que el Amulet of Accuracy guíe tus golpes!',
  },

  // ============================================================================
  // 11. DORIC'S QUEST — Doric
  // ============================================================================
  'Hello traveller! Welcome to my humble smithy north of Falador.': {
    'pt-BR': 'Olá, viajante! Bem-vindo à minha humilde forja ao norte de Falador.',
    es: '¡Hola, viajero! Bienvenido a mi humilde herrería al norte de Falador.',
  },
  'I am running terribly short on ores for my whetstones — if you bring me 6 Clay, 4 Copper Ore, and 2 Iron Ore, I will pay you 180 coins and teach you dwarven mining secrets!': {
    'pt-BR': 'Estou com muita falta de minérios para minhas pedras de amolar — se você me trouxer 6 Clay, 4 Copper Ore e 2 Iron Ore, eu lhe pagarei 180 moedas e ensinarei segredos de mineração anã!',
    es: 'Me estoy quedando sin minerales para mis piedras de afilar — ¡si me traes 6 Clay, 4 Copper Ore y 2 Iron Ore, te pagaré 180 monedas y te enseñaré secretos mineros enanos!',
  },
  'I would be glad to mine those ores for you!': {
    'pt-BR': 'Eu ficaria feliz em minerar esses minérios para você!',
    es: '¡Con gusto minaré esos minerales para ti!',
  },
  'No thanks, I am just passing through.': {
    'pt-BR': 'Não, obrigado, estou apenas de passagem.',
    es: 'No gracias, solo estoy de paso.',
  },
  "You have started the quest: Doric's Quest!": {
    'pt-BR': "Você iniciou a missão: Doric's Quest!",
    es: "¡Has comenzado la misión: Doric's Quest!",
  },
  'Grand! Bring me 6 Clay, 4 Copper Ore, and 2 Iron Ore.': {
    'pt-BR': 'Ótimo! Traga-me 6 Clay, 4 Copper Ore e 2 Iron Ore.',
    es: '¡Estupendo! Tráeme 6 Clay, 4 Copper Ore y 2 Iron Ore.',
  },
  '(Tip: Clay, Copper, and Iron rocks can all be mined at Rimmington Mine south of Falador, or Copper & Iron inside the Dwarven Mine just east of here!)': {
    'pt-BR': '(Dica: Rochas de Clay, Copper e Iron podem ser mineradas em Rimmington Mine ao sul de Falador, ou Copper e Iron dentro da Dwarven Mine logo a leste daqui!)',
    es: '(Consejo: ¡Las rocas de Clay, Copper e Iron se pueden minar en Rimmington Mine al sur de Falador, o Copper e Iron dentro de Dwarven Mine justo al este de aquí!)',
  },
  'No worries, traveller! Come back anytime.': {
    'pt-BR': 'Sem problemas, viajante! Volte quando quiser.',
    es: '¡No te preocupes, viajero! Vuelve cuando quieras.',
  },
  'Ho ho! 6 Clay, 4 Copper Ore, and 2 Iron Ore — finest quality too!': {
    'pt-BR': 'Ho ho! 6 Clay, 4 Copper Ore e 2 Iron Ore — e da melhor qualidade!',
    es: '¡Jo jo! ¡6 Clay, 4 Copper Ore y 2 Iron Ore — y de la mejor calidad!',
  },
  'Here are your 180 coins, and let me share a few dwarven mining tricks with you!': {
    'pt-BR': 'Aqui estão suas 180 moedas, e deixe-me compartilhar alguns truques de mineração anã com você!',
    es: '¡Aquí tienes tus 180 monedas, y déjame compartir algunos trucos mineros enanos contigo!',
  },
  'Rimmington Mine (south of Falador) has Clay, Copper, and Iron rocks!': {
    'pt-BR': 'Rimmington Mine (ao sul de Falador) tem rochas de Clay, Copper e Iron!',
    es: '¡Rimmington Mine (al sur de Falador) tiene rocas de Clay, Copper e Iron!',
  },
  'Thanks again for all that fine ore, friend! Feel free to use my anvils anytime!': {
    'pt-BR': 'Obrigado novamente por todo esse minério de primeira, amigo! Sinta-se à vontade para usar minhas bigornas quando quiser!',
    es: '¡Gracias de nuevo por todo ese excelente mineral, amigo! ¡Usa mis yunques cuando quieras!',
  },

  // ============================================================================
  // 12. ERNEST THE CHICKEN — Veronica & Professor Oddenstein
  // ============================================================================
  'Oh please, help me! My fiance Ernest went inside Draynor Manor an hour ago to ask for directions and never came back out!': {
    'pt-BR': 'Oh por favor, me ajude! Meu noivo Ernest entrou em Draynor Manor há uma hora para pedir informações e nunca mais saiu!',
    es: '¡Oh por favor, ayúdame! ¡Mi prometido Ernest entró en Draynor Manor hace una hora para pedir indicaciones y nunca volvió a salir!',
  },
  'I am far too frightened of the ghosts and skeletons to go in myself. Will you look for him?': {
    'pt-BR': 'Estou assustada demais com os fantasmas e esqueletos para entrar sozinha. Você vai procurá-lo?',
    es: 'Tengo demasiado miedo de los fantasmas y esqueletos para entrar yo misma. ¿Lo buscarás?',
  },
  'Aha, sounds like a quest! I will find Ernest!': {
    'pt-BR': 'Ahá, parece uma missão! Eu encontrarei Ernest!',
    es: '¡Ajá, suena a una misión! ¡Encontraré a Ernest!',
  },
  'No thanks, that manor looks haunted.': {
    'pt-BR': 'Não, obrigado, aquela mansão parece assombrada.',
    es: 'No gracias, esa mansión parece embrujada.',
  },
  'You have started the quest: Ernest the Chicken!': {
    'pt-BR': 'Você iniciou a missão: Ernest the Chicken!',
    es: '¡Has comenzado la misión: Ernest the Chicken!',
  },
  'Thank you so much! Head inside Draynor Manor and climb the staircase to the upper floor — I heard strange zapping noises coming from up there!': {
    'pt-BR': 'Muito obrigada! Entre em Draynor Manor e suba a escadaria até o andar superior — ouvi estranhos estalos elétricos vindo lá de cima!',
    es: '¡Muchas gracias! Entra en Draynor Manor y sube la escalera hasta el piso superior — ¡oí extraños chispazos viniendo de allí arriba!',
  },
  'Oh poor Ernest... whatever has happened to him?': {
    'pt-BR': 'Oh pobre Ernest... o que terá acontecido com ele?',
    es: 'Oh pobre Ernest... ¿qué le habrá pasado?',
  },
  'Please search upstairs inside Draynor Manor and see if Professor Oddenstein knows where Ernest is!': {
    'pt-BR': 'Por favor, procure no andar de cima dentro de Draynor Manor e veja se Professor Oddenstein sabe onde Ernest está!',
    es: '¡Por favor, busca en el piso de arriba dentro de Draynor Manor y mira si Professor Oddenstein sabe dónde está Ernest!',
  },
  'Professor Oddenstein turned Ernest into a CHICKEN?! Please recover the Oil Can, Rubber Tube, and Pressure Gauge for his machine!': {
    'pt-BR': 'Professor Oddenstein transformou Ernest em uma GALINHA?! Por favor, recupere o Oil Can, o Rubber Tube e o Pressure Gauge para a máquina dele!',
    es: '¡¿Professor Oddenstein convirtió a Ernest en un POLLO?! ¡Por favor, recupera el Oil Can, el Rubber Tube y el Pressure Gauge para su máquina!',
  },
  'Ernest is human again! Thank you from the bottom of our hearts!': {
    'pt-BR': 'Ernest é humano novamente! Obrigada do fundo dos nossos corações!',
    es: '¡Ernest vuelve a ser humano! ¡Gracias desde el fondo de nuestros corazones!',
  },
  'Be careful in my laboratory! One wrong lever and you might end up with feathers!': {
    'pt-BR': 'Cuidado no meu laboratório! Uma alavanca errada e você pode acabar cheio de penas!',
    es: '¡Ten cuidado en mi laboratorio! ¡Una palanca equivocada y podrías acabar con plumas!',
  },
  'Ah! Looking for Ernest? Erm... slight scientific mishap! My Transmogrification Apparatus accidentally turned him into a chicken!': {
    'pt-BR': 'Ah! Procurando por Ernest? Hmm... pequeno contratempo científico! Meu Aparelho de Transmogrificação o transformou acidentalmente em uma galinha!',
    es: '¡Ah! ¿Buscas a Ernest? Emm... ¡pequeño percance científico! ¡Mi Aparato de Transmogrificación lo convirtió accidentalmente en un pollo!',
  },
  'I can turn him right back, but three vital machine parts went missing around the manor: an Oil Can, a Rubber Tube, and a Pressure Gauge!': {
    'pt-BR': 'Posso revertê-lo na hora, mas três peças vitais da máquina sumiram pela mansão: um Oil Can, um Rubber Tube e um Pressure Gauge!',
    es: '¡Puedo devolverlo a la normalidad enseguida, pero tres piezas vitales de la máquina desaparecieron por la mansión: un Oil Can, un Rubber Tube y un Pressure Gauge!',
  },
  'Professor Oddenstein needs 3 parts: Oil Can, Rubber Tube, and Pressure Gauge!': {
    'pt-BR': 'Professor Oddenstein precisa de 3 peças: Oil Can, Rubber Tube e Pressure Gauge!',
    es: '¡Professor Oddenstein necesita 3 piezas: Oil Can, Rubber Tube y Pressure Gauge!',
  },
  'Eureka!! The Oil Can, the Rubber Tube, AND the Pressure Gauge!': {
    'pt-BR': 'Eureca!! O Oil Can, o Rubber Tube E o Pressure Gauge!',
    es: '¡Eureka! ¡El Oil Can, el Rubber Tube Y el Pressure Gauge!',
  },
  '*ZAP! CRACKLE! POOF!* Behold — Ernest is restored to human form! Take these 300 coins for your trouble!': {
    'pt-BR': '*ZAP! ESTALO! PUF!* Contemple — Ernest voltou à forma humana! Pegue estas 300 moedas pelo seu trabalho!',
    es: '*¡ZAP! ¡CHISPAZO! ¡PUF!* ¡Contempla — Ernest ha vuelto a su forma humana! ¡Toma estas 300 monedas por las molestias!',
  },
  'Grab Fish Food & Poison from lab bench (for the Fountain piranhas).': {
    'pt-BR': 'Pegar Fish Food e Poison da bancada do laboratório (para as piranhas da fonte).',
    es: 'Tomar Fish Food y Poison de la mesa del laboratorio (para las pirañas de la fuente).',
  },
  'Pull the Manor basement levers (A-B-D-E-F) to unlock the Oil Can!': {
    'pt-BR': 'Puxar as alavancas do porão da mansão (A-B-D-E-F) para destravar o Oil Can!',
    es: '¡Tirar de las palancas del sótano de la mansión (A-B-D-E-F) para desbloquear el Oil Can!',
  },
  'Where can I find the remaining parts?': {
    'pt-BR': 'Onde posso encontrar as peças restantes?',
    es: '¿Dónde puedo encontrar las piezas restantes?',
  },
  'Remember: Manor Skeletons guard the Rubber Tube, piranhas guard the Pressure Gauge in the Manor Fountain outside, and the Oil Can lies behind the basement levers (or Manor Zombies)!': {
    'pt-BR': 'Lembre-se: os Skeletons da mansão guardam o Rubber Tube, piranhas guardam o Pressure Gauge na Draynor Manor Fountain lá fora, e o Oil Can fica atrás das alavancas do porão (ou com os Zombies da mansão)!',
    es: 'Recuerda: ¡los Skeletons de la mansión custodian el Rubber Tube, las pirañas custodian el Pressure Gauge en Draynor Manor Fountain afuera, y el Oil Can está tras las palancas del sótano (o con los Zombies de la mansión)!',
  },
  "You mix Fish Food and Poison on Oddenstein's bench! Use Poisoned Fish Food on the Draynor Manor Fountain just outside the front gate!": {
    'pt-BR': 'Você mistura Fish Food e Poison na bancada de Oddenstein! Use Poisoned Fish Food na Draynor Manor Fountain logo do lado de fora do portão frontal!',
    es: '¡Mezclas Fish Food y Poison en la mesa de Oddenstein! ¡Usa Poisoned Fish Food en Draynor Manor Fountain justo afuera del portón principal!',
  },
  'Clever! Use that Poisoned Fish Food on the Draynor Manor Fountain right outside the front gate to clear the piranhas and grab the Pressure Gauge!': {
    'pt-BR': 'Esperto! Use essa Poisoned Fish Food na Draynor Manor Fountain logo do lado de fora do portão frontal para dar cabo das piranhas e pegar o Pressure Gauge!',
    es: '¡Astuto! ¡Usa esa Poisoned Fish Food en Draynor Manor Fountain justo afuera del portón principal para eliminar a las pirañas y recoger el Pressure Gauge!',
  },
  'You pull levers A, B, D, E, and F in the Manor basement and retrieve the Oil Can!': {
    'pt-BR': 'Você puxa as alavancas A, B, D, E e F no porão da mansão e recupera o Oil Can!',
    es: '¡Tiras de las palancas A, B, D, E y F en el sótano de la mansión y recuperas el Oil Can!',
  },
  'Splendid puzzle work! You unlocked the basement chamber and recovered the Oil Can!': {
    'pt-BR': 'Excelente trabalho no quebra-cabeça! Você destrancou a câmara do porão e recuperou o Oil Can!',
    es: '¡Espléndido trabajo con el acertijo! ¡Desbloqueaste la cámara del sótano y recuperaste el Oil Can!',
  },
  '1) Oil Can: basement levers (here) or Manor Zombies. 2) Rubber Tube: slay a Skeleton on the Manor grounds. 3) Pressure Gauge: use Poisoned Fish Food on the Draynor Manor Fountain outside!': {
    'pt-BR': '1) Oil Can: alavancas do porão (aqui) ou Zombies da mansão. 2) Rubber Tube: mate um Skeleton nos terrenos da mansão. 3) Pressure Gauge: use Poisoned Fish Food na Draynor Manor Fountain lá fora!',
    es: '1) Oil Can: palancas del sótano (aquí) o Zombies de la mansión. 2) Rubber Tube: derrota a un Skeleton en los terrenos de la mansión. 3) Pressure Gauge: ¡usa Poisoned Fish Food en Draynor Manor Fountain afuera!',
  },
  'No more accidental poultry transformations this week, I promise!': {
    'pt-BR': 'Chega de transformações acidentais em aves esta semana, eu prometo!',
    es: '¡No más transformaciones accidentales en aves de corral esta semana, lo prometo!',
  },

  // ============================================================================
  // QUEST WORLD OBJECTS, ITEM-ON-OBJECT, ITEM-ON-ITEM & BOSS KILL MESSAGES
  // ============================================================================
  'The coffin is closed and peaceful. The ghost rests at last.': {
    'pt-BR': 'O caixão está fechado e sereno. O fantasma descansa enfim.',
    es: 'El ataúd está cerrado y en paz. El fantasma descansa al fin.',
  },
  'You hear faint moaning from the coffin. Seek out Father Urhney in Lumbridge Swamp to learn how to speak with spirits!': {
    'pt-BR': 'Você ouve gemidos suaves vindos do caixão. Procure Father Urhney em Lumbridge Swamp para aprender a falar com espíritos!',
    es: 'Oyes débiles gemidos desde el ataúd. ¡Busca a Father Urhney en Lumbridge Swamp para aprender a hablar con los espíritus!',
  },
  'You peer into the weathered coffin. Perhaps Father Aereck in the church knows who haunts it.': {
    'pt-BR': 'Você espia dentro do caixão desgastado. Talvez Father Aereck na igreja saiba quem o assombra.',
    es: 'Te asomas al deteriorado ataúd. Tal vez Father Aereck en la iglesia sepa quién lo ronda.',
  },
  'A translucent ghost rises slowly from the coffin!': {
    'pt-BR': 'Um fantasma translúcido se ergue lentamente do caixão!',
    es: '¡Un fantasma translúcido se eleva lentamente del ataúd!',
  },
  'The Restless Ghost hovers beside the coffin.': {
    'pt-BR': 'Restless Ghost flutua ao lado do caixão.',
    es: 'Restless Ghost flota junto al ataúd.',
  },
  'Tip: Use the Muddy Skull on the coffin to put the ghost to rest!': {
    'pt-BR': 'Dica: Use o Muddy Skull no caixão para dar descanso ao fantasma!',
    es: 'Consejo: ¡Usa el Muddy Skull en el ataúd para dar descanso al fantasma!',
  },
  'An ancient stone altar. You see no reason to disturb it.': {
    'pt-BR': 'Um antigo altar de pedra. Você não vê motivo para perturbá-lo.',
    es: 'Un antiguo altar de piedra. No ves motivo para perturbarlo.',
  },
  'The altar stands empty now that the ghost has been laid to rest.': {
    'pt-BR': 'O altar permanece vazio agora que o fantasma descansou em paz.',
    es: 'El altar permanece vacío ahora que el fantasma descansa en paz.',
  },
  'You already have the Muddy Skull! Return it to the coffin in Lumbridge Graveyard.': {
    'pt-BR': 'Você já tem o Muddy Skull! Leve-o de volta ao caixão em Lumbridge Graveyard.',
    es: '¡Ya tienes el Muddy Skull! Devuélvelo al ataúd en Lumbridge Graveyard.',
  },
  'You take the Muddy Skull from the altar! A Skeleton Warlock attacks to stop you!': {
    'pt-BR': 'Você pega o Muddy Skull do altar! Um Skeleton Warlock ataca para impedi-lo!',
    es: '¡Tomas el Muddy Skull del altar! ¡Un Skeleton Warlock ataca para detenerte!',
  },
  'Give back that skull!': {
    'pt-BR': 'Devolva esse crânio!',
    es: '¡Devuelve ese cráneo!',
  },
  'You already have a clove of garlic.': {
    'pt-BR': 'Você já tem um dente de Garlic.',
    es: 'Ya tienes un diente de Garlic.',
  },
  'Your inventory is too full to take the garlic.': {
    'pt-BR': 'Seu inventário está cheio demais para pegar o Garlic.',
    es: 'Tu inventario está demasiado lleno para tomar el Garlic.',
  },
  'You search the cupboard and find a clove of pungent Garlic!': {
    'pt-BR': 'Você vasculha o armário e encontra um dente de Garlic de cheiro forte!',
    es: '¡Registras el armario y encuentras un diente de Garlic de olor penetrante!',
  },
  "Count Draynor's coffin stands empty. The vampyre is no more.": {
    'pt-BR': 'O caixão de Count Draynor está vazio. O vampiro não existe mais.',
    es: 'El ataúd de Count Draynor está vacío. El vampiro ya no existe.',
  },
  'You should speak to Morgan and Dr. Harlow before disturbing what sleeps inside!': {
    'pt-BR': 'Você deveria falar com Morgan e Dr. Harlow antes de perturbar o que dorme lá dentro!',
    es: '¡Deberías hablar con Morgan y Dr. Harlow antes de perturbar lo que duerme adentro!',
  },
  'Count Draynor is already awake and lunging at you!': {
    'pt-BR': 'Count Draynor já está acordado e avançando sobre você!',
    es: '¡Count Draynor ya está despierto y abalanzándose sobre ti!',
  },
  'Who dares disturb my eternal slumber?!': {
    'pt-BR': 'Quem ousa perturbar meu sono eterno?!',
    es: '¡¿Quién osa perturbar mi sueño eterno?!',
  },
  'The pungent smell of your Garlic visibly weakens Count Draynor!': {
    'pt-BR': 'O cheiro forte do seu Garlic enfraquece Count Draynor visivelmente!',
    es: '¡El olor penetrante de tu Garlic debilita visiblemente a Count Draynor!',
  },
  'Count Draynor rises from his coffin!': {
    'pt-BR': 'Count Draynor se ergue de seu caixão!',
    es: '¡Count Draynor se levanta de su ataúd!',
  },
  'You board the Lady Lumbridge and sail across the rocky shoals to Crandor Island!': {
    'pt-BR': 'Você embarca no Lady Lumbridge e navega pelos recifes rochosos até Crandor Island!',
    es: '¡Abordas el Lady Lumbridge y navegas por los arrecifes rocosos hasta Crandor Island!',
  },
  'The Lady Lumbridge has a gaping hole in its hull! Bring the Crandor Map plus 3 Planks & 90 Steel Nails to Captain Ned in Draynor Village to repair it.': {
    'pt-BR': 'O Lady Lumbridge tem um enorme buraco no casco! Leve o Crandor Map mais 3 Planks e 90 Steel Nails para Captain Ned em Draynor Village para consertá-lo.',
    es: '¡El Lady Lumbridge tiene un enorme agujero en el casco! Lleva el Crandor Map más 3 Planks y 90 Steel Nails a Captain Ned en Draynor Village para repararlo.',
  },
  'The ghost is already at peace.': {
    'pt-BR': 'O fantasma já está em paz.',
    es: 'El fantasma ya está en paz.',
  },
  'Nothing interesting happens.': {
    'pt-BR': 'Nada de interessante acontece.',
    es: 'No ocurre nada interesante.',
  },
  'Thank you, mortal... farewell!': {
    'pt-BR': 'Obrigado, mortal... adeus!',
    es: '¡Gracias, mortal... adiós!',
  },
  'You gently place the Muddy Skull inside the coffin. The Restless Ghost fades peacefully away.': {
    'pt-BR': 'Você coloca gentilmente o Muddy Skull dentro do caixão. Restless Ghost desaparece em paz.',
    es: 'Colocas suavemente el Muddy Skull dentro del ataúd. Restless Ghost se desvanece en paz.',
  },
  "You pour the water down the drain and wash Sir Prysin's Silverlight Key straight out of the grate!": {
    'pt-BR': 'Você despeja a água pelo ralo e solta a Silverlight Key de Sir Prysin direto da grade!',
    es: '¡Viertes el agua por el desagüe y sacas la Silverlight Key de Sir Prysin directo de la rejilla!',
  },
  'Speak to Veronica and Professor Oddenstein before disturbing the fountain piranhas!': {
    'pt-BR': 'Fale com Veronica e Professor Oddenstein antes de perturbar as piranhas da fonte!',
    es: '¡Habla con Veronica y Professor Oddenstein antes de molestar a las pirañas de la fuente!',
  },
  "The piranhas gobble the unpoisoned fish food eagerly! Grab Poisoned Fish Food from Professor Oddenstein's lab bench!": {
    'pt-BR': 'As piranhas devoram a comida de peixe sem veneno avidamente! Pegue Poisoned Fish Food na bancada do laboratório de Professor Oddenstein!',
    es: '¡Las pirañas devoran con avidez la comida sin veneno! ¡Recoge Poisoned Fish Food de la mesa del laboratorio de Professor Oddenstein!',
  },
  'You already retrieved the Pressure Gauge from the fountain.': {
    'pt-BR': 'Você já recuperou o Pressure Gauge da fonte.',
    es: 'Ya recuperaste el Pressure Gauge de la fuente.',
  },
  'You toss the Poisoned Fish Food into the fountain — the piranhas float belly-up and you retrieve the Pressure Gauge!': {
    'pt-BR': 'Você joga a Poisoned Fish Food na fonte — as piranhas boiam de barriga para cima e você recupera o Pressure Gauge!',
    es: '¡Arrojas la Poisoned Fish Food a la fuente — las pirañas flotan panza arriba y recuperas el Pressure Gauge!',
  },
  'You mix the red and yellow dye to make Orange dye.': {
    'pt-BR': 'Você mistura Red Dye e Yellow Dye para fazer Orange Dye.',
    es: 'Mezclas Red Dye y Yellow Dye para hacer Orange Dye.',
  },
  'You mix the blue and yellow dye to make Green dye.': {
    'pt-BR': 'Você mistura Blue Dye e Yellow Dye para fazer Green Dye.',
    es: 'Mezclas Blue Dye y Yellow Dye para hacer Green Dye.',
  },
  'You mix the red and blue dye to make Purple dye.': {
    'pt-BR': 'Você mistura Red Dye e Blue Dye para fazer Purple Dye.',
    es: 'Mezclas Red Dye y Blue Dye para hacer Purple Dye.',
  },
  'You dye the goblin mail bright orange.': {
    'pt-BR': 'Você tinge a Goblin Mail de laranja vivo.',
    es: 'Tiñes la Goblin Mail de naranja brillante.',
  },
  'You dye the goblin mail bright blue.': {
    'pt-BR': 'Você tinge a Goblin Mail de azul vivo.',
    es: 'Tiñes la Goblin Mail de azul brillante.',
  },
  "You need all three Crandor Map fragments (Melzar's Maze, Ice Mountain Oracle, and Wormbrain) to assemble the map!": {
    'pt-BR': "Você precisa de todos os três fragmentos do Crandor Map (Melzar's Maze, Oracle de Ice Mountain e Wormbrain) para montar o mapa!",
    es: "¡Necesitas los tres fragmentos del Crandor Map (Melzar's Maze, Oracle de Ice Mountain y Wormbrain) para armar el mapa!",
  },
  'You carefully piece together all three fragments into the complete Crandor Map! Take it to Captain Ned in Draynor Village.': {
    'pt-BR': 'Você junta cuidadosamente os três fragmentos no Crandor Map completo! Leve-o a Captain Ned em Draynor Village.',
    es: '¡Unes cuidadosamente los tres fragmentos para formar el Crandor Map completo! Llévalo a Captain Ned en Draynor Village.',
  },
  "You hammer the wooden stake straight through Count Draynor's heart!": {
    'pt-BR': 'Você crava a Stake de madeira direto no coração de Count Draynor!',
    es: '¡Clavas la Stake de madera directo en el corazón de Count Draynor!',
  },
  'Without both a Stake and a Hammer, Count Draynor dissolves into mist and retreats to his coffin!': {
    'pt-BR': 'Sem uma Stake e um Hammer juntos, Count Draynor se dissolve em névoa e recua para seu caixão!',
    es: '¡Sin una Stake y un Hammer juntos, Count Draynor se disuelve en niebla y regresa a su ataúd!',
  },
  'You raise Silverlight high and chant: "Carlem... Aber... Camerinthum... Purchai... Gabindo!" Delrith is banished back to the abyss!': {
    'pt-BR': 'Você ergue Silverlight ao alto e entoa: "Carlem... Aber... Camerinthum... Purchai... Gabindo!" Delrith é banido de volta ao abismo!',
    es: '¡Alzas Silverlight en lo alto y recitas: "Carlem... Aber... Camerinthum... Purchai... Gabindo!" ¡Delrith es desterrado de vuelta al abismo!',
  },
  'Delrith reforms! You must wield Silverlight to banish him!': {
    'pt-BR': 'Delrith se recompõe! Você precisa empunhar Silverlight para bani-lo!',
    es: '¡Delrith se recompone! ¡Debes empuñar Silverlight para desterrarlo!',
  },
  "You spot Sir Prysin's Silverlight Key glinting in the sewer grate and scoop it up!": {
    'pt-BR': 'Você avista a Silverlight Key de Sir Prysin brilhando na grade do esgoto e a recolhe!',
    es: '¡Divisas la Silverlight Key de Sir Prysin brillando en la rejilla de la alcantarilla y la recoges!',
  },
  'You have slain the mighty emerald dragon Elvarg! Return to Oziach west of Edgeville to claim your reward and unlock the Rune Platebody!': {
    'pt-BR': 'Você matou o poderoso dragão esmeralda Elvarg! Volte a Oziach a oeste de Edgeville para resgatar sua recompensa e desbloquear a Rune Platebody!',
    es: '¡Has derrotado al poderoso dragón esmeralda Elvarg! ¡Regresa con Oziach al oeste de Edgeville para reclamar tu recompensa y desbloquear la Rune Platebody!',
  },
  "You recover Lozar's Crandor Map fragment from Wormbrain!": {
    'pt-BR': 'Você recupera o fragmento do Crandor Map de Lozar com Wormbrain!',
    es: '¡Recuperas el fragmento del Crandor Map de Lozar de Wormbrain!',
  },
  "You claim Melzar's Crandor Map fragment from the fallen guardian of Melzar's Maze!": {
    'pt-BR': "Você obtém o fragmento do Crandor Map de Melzar do guardião caído de Melzar's Maze!",
    es: "¡Reclamas el fragmento del Crandor Map de Melzar del guardián caído de Melzar's Maze!",
  },
  "The Draynor Manor skeleton drops Professor Oddenstein's Rubber Tube!": {
    'pt-BR': 'O esqueleto de Draynor Manor deixa cair o Rubber Tube de Professor Oddenstein!',
    es: '¡El esqueleto de Draynor Manor suelta el Rubber Tube de Professor Oddenstein!',
  },
  "The Draynor Manor zombie drops Professor Oddenstein's Oil Can!": {
    'pt-BR': 'O zumbi de Draynor Manor deixa cair o Oil Can de Professor Oddenstein!',
    es: '¡El zombi de Draynor Manor suelta el Oil Can de Professor Oddenstein!',
  },
};

export const PATTERN_RULES: readonly PatternTranslationRule[] = [
  // Quest Completion Banner Chat
  {
    pattern: /^Congratulations! You have completed (.+)! \(\+(\d+) QP, total (\d+) QP\)$/,
    'pt-BR': (_m, name, qp, total) =>
      `Parabéns! Você concluiu ${name}! (+${qp} QP, total ${total} QP)`,
    es: (_m, name, qp, total) =>
      `¡Felicidades! ¡Has completado ${name}! (+${qp} QP, total ${total} QP)`,
  },

  // Cook's Assistant Dynamic Lines & Chat
  {
    pattern:
      /^Splendid! I can take your (.+) right now and keep them fresh while you fetch the rest!$/,
    'pt-BR': (_m, items) =>
      `Esplêndido! Posso pegar ${items.replace(/ and /g, ' e ')} agora mesmo e manter tudo fresco enquanto você busca o resto!`,
    es: (_m, items) =>
      `¡Espléndido! Puedo guardar ${items.replace(/ and /g, ' y ')} ahora mismo y mantenerlos frescos mientras buscas el resto!`,
  },
  {
    pattern: /^You hand the Cook: (.+)\.$/,
    'pt-BR': (_m, items) => `Você entrega ao Cook: ${items}.`,
    es: (_m, items) => `Le entregas a Cook: ${items}.`,
  },
  {
    pattern: /^I still need: (.+)\.$/,
    'pt-BR': (_m, list) => `Ainda preciso de: ${translateSemicolonList(list, COOK_MISSING_PARTS, 'pt-BR')}.`,
    es: (_m, list) => `Todavía necesito: ${translateSemicolonList(list, COOK_MISSING_PARTS, 'es')}.`,
  },

  // Sheep Shearer Dynamic Lines & Chat
  {
    pattern: /^You need (\d+) more Balls of Wool in your inventory!$/,
    'pt-BR': (_m, n) => `Você precisa de mais ${n} Balls of Wool no seu inventário!`,
    es: (_m, n) => `¡Necesitas ${n} Balls of Wool más en tu inventario!`,
  },
  {
    pattern: /^I can take those (\d+) Balls? of Wool now! That will bring you to (\d+)\/20\.$/,
    'pt-BR': (_m, n, tot) =>
      `Posso pegar ${n === '1' ? 'essa 1 Ball of Wool' : `essas ${n} Balls of Wool`} agora! Assim você chega a ${tot}/20.`,
    es: (_m, n, tot) =>
      `¡Puedo llevarme ${n === '1' ? 'esa 1 Ball of Wool' : `esas ${n} Balls of Wool`} ahora! Eso te dejará en ${tot}/20.`,
  },
  {
    pattern: /^You hand Fred (\d+) Balls? of Wool \((\d+)\/20 delivered\)\.$/,
    'pt-BR': (_m, n, tot) => `Você entrega ${n} Balls of Wool para Fred (${tot}/20 entregues).`,
    es: (_m, n, tot) => `Le entregas ${n} Balls of Wool a Fred (${tot}/20 entregadas).`,
  },
  {
    pattern: /^How are those 20 Balls of Wool coming along\? You have delivered (\d+)\/20 so far\.$/,
    'pt-BR': (_m, tot) =>
      `Como estão indo aquelas 20 Balls of Wool? Você já entregou ${tot}/20 até agora.`,
    es: (_m, tot) =>
      `¿Cómo van esas 20 Balls of Wool? Has entregado ${tot}/20 hasta ahora.`,
  },

  // Demon Slayer — Sir Prysin & Wizard Traiborn Dynamic Lines, Options & Chat
  {
    pattern: /^Keys still needed: (.+)\.$/,
    'pt-BR': (_m, list) =>
      `Chaves ainda necessárias: ${translateSemicolonList(list, PRYSIN_NEED_PARTS, 'pt-BR')}.`,
    es: (_m, list) =>
      `Llaves aún necesarias: ${translateSemicolonList(list, PRYSIN_NEED_PARTS, 'es')}.`,
  },
  {
    pattern: /^Still needed: (.+)\.$/,
    'pt-BR': (_m, list) =>
      `Ainda necessário: ${translateSemicolonList(list, PRYSIN_NEED_PARTS, 'pt-BR')}.`,
    es: (_m, list) =>
      `Todavía hace falta: ${translateSemicolonList(list, PRYSIN_NEED_PARTS, 'es')}.`,
  },
  {
    pattern:
      /^Ah! Sir Prysin's Silverlight key! I can conjure it from the Thingummywut, but I need (\d+) more unnoted regular Bones!$/,
    'pt-BR': (_m, n) =>
      `Ah! A Silverlight Key de Sir Prysin! Posso conjurá-la do Thingummywut, mas preciso de mais ${n} Bones comuns (não em nota)!`,
    es: (_m, n) =>
      `¡Ah! ¡La Silverlight Key de Sir Prysin! Puedo conjurarla del Thingummywut, ¡pero necesito ${n} Bones normales (sin nota) más!`,
  },
  {
    pattern: /^I see you have (\d+) unnoted Bones in your pack\. Shall I take (\d+) of them\?$/,
    'pt-BR': (_m, have, take) =>
      `Vejo que você tem ${have} Bones (não em nota) na mochila. Posso pegar ${take} deles?`,
    es: (_m, have, take) =>
      `Veo que tienes ${have} Bones (sin nota) en tu mochila. ¿Me llevo ${take} de ellos?`,
  },
  {
    pattern: /^Hand over (\d+) Bones to Wizard Traiborn\.$/,
    'pt-BR': (_m, n) => `Entregar ${n} Bones para Wizard Traiborn.`,
    es: (_m, n) => `Entregar ${n} Bones a Wizard Traiborn.`,
  },
  {
    pattern: /^You give Wizard Traiborn (\d+) Bones \((\d+)\/25 delivered\)\.$/,
    'pt-BR': (_m, n, tot) =>
      `Você entrega ${n} Bones para Wizard Traiborn (${tot}/25 entregues).`,
    es: (_m, n, tot) =>
      `Le entregas ${n} Bones a Wizard Traiborn (${tot}/25 entregados).`,
  },
  {
    pattern:
      /^Splendid! That makes (\d+)\/25 Bones\. Bring me (\d+) more unnoted Bones and I will conjure the key!$/,
    'pt-BR': (_m, tot, rem) =>
      `Esplêndido! Isso soma ${tot}/25 Bones. Traga mais ${rem} Bones (não em nota) e eu conjurarei a chave!`,
    es: (_m, tot, rem) =>
      `¡Espléndido! Ya van ${tot}/25 Bones. ¡Tráeme ${rem} Bones (sin nota) más y conjuraré la llave!`,
  },
  {
    pattern:
      /^Sir Prysin's Silverlight key\? Oh yes, I need (\d+) more unnoted regular Bones to conjure it from the Thingummywut!$/,
    'pt-BR': (_m, n) =>
      `A Silverlight Key de Sir Prysin? Ah sim, preciso de mais ${n} Bones comuns (não em nota) para conjurá-la do Thingummywut!`,
    es: (_m, n) =>
      `¿La Silverlight Key de Sir Prysin? ¡Ah, sí! ¡Necesito ${n} Bones normales (sin nota) más para conjurarla del Thingummywut!`,
  },

  // Dragon Slayer — Champions' Guild Quest Point Gate
  {
    pattern:
      /^Only true heroes with at least (\d+) Quest Points may enter the Champions' Guild and undertake Dragon Slayer!$/,
    'pt-BR': (_m, qp) =>
      `Apenas verdadeiros heróis com pelo menos ${qp} Pontos de Missão podem entrar na Champions' Guild e encarar Dragon Slayer!`,
    es: (_m, qp) =>
      `¡Solo los verdaderos héroes con al menos ${qp} Puntos de Misión pueden entrar en Champions' Guild y emprender Dragon Slayer!`,
  },
  {
    pattern:
      /^You currently hold (\d+) Quest Points — complete more quests across Gielinor and return!$/,
    'pt-BR': (_m, qp) =>
      `Você possui atualmente ${qp} Pontos de Missão — conclua mais missões por Gielinor e retorne!`,
    es: (_m, qp) =>
      `Actualmente tienes ${qp} Puntos de Misión — ¡completa más misiones por Gielinor y regresa!`,
  },

  // Imp Catcher Dynamic Line
  {
    pattern: /^Still hunting those tricky Imps\? I still need: (.+)\.$/,
    'pt-BR': (_m, list) => `Ainda caçando aqueles Imps travessos? Ainda preciso de: ${list}.`,
    es: (_m, list) => `¿Aún cazando a esos Imps traviesos? Todavía necesito: ${list}.`,
  },

  // Doric's Quest Dynamic Line
  {
    pattern:
      /^How is the ore gathering going\? You have (\d+)\/6 Clay, (\d+)\/4 Copper Ore, and (\d+)\/2 Iron Ore\.$/,
    'pt-BR': (_m, c, cu, fe) =>
      `Como está indo a coleta de minérios? Você tem ${c}/6 Clay, ${cu}/4 Copper Ore e ${fe}/2 Iron Ore.`,
    es: (_m, c, cu, fe) =>
      `¿Cómo va la recolección de minerales? Tienes ${c}/6 Clay, ${cu}/4 Copper Ore y ${fe}/2 Iron Ore.`,
  },

  // Ernest the Chicken Dynamic Line
  {
    pattern: /^Still missing: (.+)\.$/,
    'pt-BR': (_m, list) => `Ainda faltam: ${list}.`,
    es: (_m, list) => `Todavía faltan: ${list}.`,
  },

  // Quest Completion Scroll Reward Lines (completeQuest)
  {
    pattern: /^(\d+) Quest Points?$/,
    'pt-BR': (_m, n) => `${n} Ponto${n === '1' ? '' : 's'} de Missão`,
    es: (_m, n) => `${n} Punto${n === '1' ? '' : 's'} de Misión`,
  },
  {
    pattern:
      /^([\d.,]+) (Attack|Defence|Strength|Hitpoints|Ranged|Prayer|Magic|Cooking|Woodcutting|Fletching|Fishing|Firemaking|Crafting|Smithing|Mining|Herblore|Agility|Thieving|Slayer|Runecrafting|Farming|Construction|Hunter) XP$/,
    'pt-BR': (_m, amount, skill) => `${amount} XP de ${SKILL_NAME_MAP[skill]?.['pt-BR'] ?? skill}`,
    es: (_m, amount, skill) => `${amount} XP de ${SKILL_NAME_MAP[skill]?.es ?? skill}`,
  },
];
