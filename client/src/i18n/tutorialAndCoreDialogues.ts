// Open OldRune — Wave 17 Full Trilingual Localization (`EN | PT-BR | ES`)
// Complete coverage for:
// - Tutorial Island (`server/systems/tutorial.ts` + `TUTORIAL_STEPS` in `shared/quests.ts`)
// - Core Town NPCs, Tutors, Salons, Charters, Stronghold Quizzes (`server/systems/npcAI.ts`)
// - Banking (`server/systems/banking.ts`), Trading (`server/systems/trading.ts`),
//   Grand Exchange (`server/systems/grandExchange.ts`), Shops (`server/systems/shops.ts`),
//   Prayer (`server/systems/prayer.ts`), Beginner Clues (`server/systems/clues.ts` + `BEGINNER_CLUE_STEPS`),
//   Wilderness (`server/systems/wilderness.ts`), and Core Interactions (`server/systems/index.ts`).
//
// HARD RULE: Proper NPC, Item, Place, Spell, Prayer & Quest names remain 100% original English.

export type ExactTranslationMap = Record<string, { 'pt-BR': string; es: string }>;

export interface PatternTranslationRule {
  pattern: RegExp;
  'pt-BR': string | ((...args: string[]) => string);
  es: string | ((...args: string[]) => string);
}

const COMPASS_DIR_MAP: Record<string, { 'pt-BR': string; es: string }> = {
  north: { 'pt-BR': 'norte', es: 'norte' },
  south: { 'pt-BR': 'sul', es: 'sur' },
  east: { 'pt-BR': 'leste', es: 'este' },
  west: { 'pt-BR': 'oeste', es: 'oeste' },
  'north-east': { 'pt-BR': 'nordeste', es: 'noreste' },
  'north-west': { 'pt-BR': 'noroeste', es: 'noroeste' },
  'south-east': { 'pt-BR': 'sudeste', es: 'sureste' },
  'south-west': { 'pt-BR': 'sudoeste', es: 'suroeste' },
  'very close by': { 'pt-BR': 'bem perto daqui', es: 'muy cerca de aquí' },
};

const BANK_SOURCE_MAP: Record<string, { 'pt-BR': string; es: string }> = {
  'The bank': { 'pt-BR': 'O banco', es: 'El banco' },
  'The banker': { 'pt-BR': 'O banqueiro', es: 'El banquero' },
  'The bank booth': { 'pt-BR': 'O caixa do banco', es: 'La ventanilla del banco' },
};

const ALTAR_ELEM_LABEL: Record<string, string> = {
  air: 'Air',
  mind: 'Mind',
  water: 'Water',
  earth: 'Earth',
  fire: 'Fire',
  body: 'Body',
};

export const EXACT_MAP: ExactTranslationMap = {
  // ==========================================================================
  // TUTORIAL ISLAND — STAGE 0..25 TITLES & BASE INSTRUCTIONS (`shared/quests.ts`)
  // ==========================================================================
  'Design Your Character': {
    'pt-BR': 'Crie seu Personagem',
    es: 'Diseña tu Personaje',
  },
  'Customize your appearance and click Accept to begin your adventure on Tutorial Island.': {
    'pt-BR': 'Personalize sua aparência e clique em Aceitar para começar sua aventura em Tutorial Island.',
    es: 'Personaliza tu apariencia y haz clic en Aceptar para comenzar tu aventura en Tutorial Island.',
  },
  'Getting Started': {
    'pt-BR': 'Primeiros Passos',
    es: 'Primeros Pasos',
  },
  'Talk to the Gielinor Guide standing in front of you.': {
    'pt-BR': 'Fale com o Gielinor Guide parado à sua frente.',
    es: 'Habla con el Gielinor Guide que está frente a ti.',
  },
  'Options Menu': {
    'pt-BR': 'Menu de Opções',
    es: 'Menú de Ajustes',
  },
  'Click the flashing Settings wrench icon, then talk to the Gielinor Guide and exit through the east door.': {
    'pt-BR': 'Clique no ícone piscante de chave inglesa (Opções), fale novamente com o Gielinor Guide e saia pela porta leste.',
    es: 'Haz clic en el icono parpadeante de llave inglesa (Ajustes), habla de nuevo con el Gielinor Guide y sal por la puerta este.',
  },
  'Survival Expert': {
    'pt-BR': 'Survival Expert',
    es: 'Survival Expert',
  },
  'Walk east and talk to the Survival Expert to receive your Bronze Axe and Tinderbox.': {
    'pt-BR': 'Caminhe para o leste e fale com a Survival Expert para receber seu Bronze Axe e Tinderbox.',
    es: 'Camina hacia el este y habla con la Survival Expert para recibir tu Bronze Axe y Tinderbox.',
  },
  'Woodcutting & Firemaking': {
    'pt-BR': 'Corte de Lenha e Arte do Fogo',
    es: 'Tala y Fuego',
  },
  'Chop down a Tree to get Logs, then Use your Tinderbox on the Logs to light a fire.': {
    'pt-BR': 'Corte uma árvore para obter Logs, depois use seu Tinderbox nos Logs para acender uma fogueira.',
    es: 'Tala un árbol para obtener Logs, luego usa tu Tinderbox en los Logs para encender una fogata.',
  },
  'Your Skills': {
    'pt-BR': 'Suas Perícias',
    es: 'Tus Habilidades',
  },
  'Click the flashing Skills tab, then speak to the Survival Expert again for a Small Fishing Net.': {
    'pt-BR': 'Clique na aba piscante de Perícias e fale novamente com a Survival Expert para receber uma Small Fishing Net.',
    es: 'Haz clic en la pestaña parpadeante de Habilidades y habla de nuevo con la Survival Expert para recibir una Small Fishing Net.',
  },
  'Fishing & Cooking': {
    'pt-BR': 'Pesca e Culinária',
    es: 'Pesca y Cocina',
  },
  'Click the Net Fishing Spot to catch Raw Shrimps, then Use them on your fire to cook them.': {
    'pt-BR': 'Clique no Net Fishing Spot para pescar Raw Shrimps e depois use-os na sua fogueira para cozinhá-los.',
    es: 'Haz clic en el Net Fishing Spot para pescar Raw Shrimps y luego úsalos en tu fogata para cocinarlos.',
  },
  'Moving On': {
    'pt-BR': 'Seguindo em Frente',
    es: 'Siguiendo Adelante',
  },
  "Open the wooden gate south of the glade and follow the path to the Master Chef's kitchen.": {
    'pt-BR': 'Abra o portão de madeira ao sul da clareira e siga o caminho até a cozinha do Master Chef.',
    es: 'Abre la puerta de madera al sur del claro y sigue el camino hasta la cocina del Master Chef.',
  },
  'Master Chef': {
    'pt-BR': 'Master Chef',
    es: 'Master Chef',
  },
  'Talk to the Master Chef inside the kitchen to learn how to bake bread.': {
    'pt-BR': 'Fale com o Master Chef dentro da cozinha para aprender a assar Bread.',
    es: 'Habla con el Master Chef dentro de la cocina para aprender a hornear Bread.',
  },
  'Making Dough & Baking': {
    'pt-BR': 'Preparando Massa e Assando',
    es: 'Hacer Masa y Hornear',
  },
  'Use the Pot of Flour on the Bucket of Water to make Bread Dough, then bake it on the Cooking Range.': {
    'pt-BR': 'Use o Pot of Flour no Bucket of Water para fazer Bread Dough e depois asse no Cooking Range.',
    es: 'Usa el Pot of Flour en el Bucket of Water para hacer Bread Dough y luego hornéalo en el Cooking Range.',
  },
  'Running & Emotes': {
    'pt-BR': 'Corrida e Gestos',
    es: 'Correr y Gestos',
  },
  "Toggle Run ON (or click the Emotes tab), then exit the south kitchen door and head to the Quest Guide's house.": {
    'pt-BR': 'Ative a Corrida (ou clique na aba Gestos), depois saia pela porta da cozinha e vá até a casa do Quest Guide.',
    es: 'Activa Correr (o haz clic en la pestaña Gestos), luego sal por la puerta de la cocina y dirígete a la casa del Quest Guide.',
  },
  'Quest Guide': {
    'pt-BR': 'Quest Guide',
    es: 'Quest Guide',
  },
  'Talk to the Quest Guide, open the flashing Quests tab, then talk to him again.': {
    'pt-BR': 'Fale com o Quest Guide, abra a aba piscante de Missões e depois fale com ele novamente.',
    es: 'Habla con el Quest Guide, abre la pestaña parpadeante de Misiones y luego habla con él otra vez.',
  },
  'Into the Cavern': {
    'pt-BR': 'Rumo à Caverna',
    es: 'Hacia la Caverna',
  },
  "Climb down the ladder inside the Quest Guide's house to reach the mining cavern.": {
    'pt-BR': 'Desça pela escada dentro da casa do Quest Guide para chegar à caverna de mineração.',
    es: 'Baja por la escalera dentro de la casa del Quest Guide para llegar a la caverna minera.',
  },
  'Prospecting Rocks': {
    'pt-BR': 'Analisando Rochas',
    es: 'Prospección de Rocas',
  },
  'Talk to the Mining Instructor, then right-click Prospect on both a Tin rock and a Copper rock.': {
    'pt-BR': 'Fale com o Mining Instructor e depois clique com o botão direito em Analisar em uma rocha de Tin e em uma rocha de Copper.',
    es: 'Habla con el Mining Instructor y luego haz clic derecho en Prospeccionar en una roca de Tin y en una de Copper.',
  },
  'Mining Ore': {
    'pt-BR': 'Minerando Minérios',
    es: 'Minando Mineral',
  },
  'Talk to the Mining Instructor for a Bronze Pickaxe, then mine 1 Tin Ore and 1 Copper Ore.': {
    'pt-BR': 'Fale com o Mining Instructor para receber um Bronze Pickaxe e minere 1 Tin Ore e 1 Copper Ore.',
    es: 'Habla con el Mining Instructor para recibir un Bronze Pickaxe y mina 1 Tin Ore y 1 Copper Ore.',
  },
  'Smelting Bronze': {
    'pt-BR': 'Fundindo Bronze',
    es: 'Fundiendo Bronce',
  },
  'Smelt your Tin and Copper ores into a Bronze Bar at the Furnace, then talk to the Mining Instructor.': {
    'pt-BR': 'Funda seus minérios de Tin e Copper em uma Bronze Bar na fornalha e depois fale com o Mining Instructor.',
    es: 'Funde tus minerales de Tin y Copper en una Bronze Bar en el horno y luego habla con el Mining Instructor.',
  },
  'Smithing a Dagger': {
    'pt-BR': 'Forjando uma Adaga',
    es: 'Forjando una Daga',
  },
  'Use your Bronze Bar on the Anvil to smith a Bronze Dagger, then pass through the east cavern gate.': {
    'pt-BR': 'Use sua Bronze Bar na bigorna para forjar uma Bronze Dagger e depois atravesse o portão leste da caverna.',
    es: 'Usa tu Bronze Bar en el yunque para forjar una Bronze Dagger y luego cruza la puerta este de la caverna.',
  },
  'Worn Equipment': {
    'pt-BR': 'Equipamento Vestido',
    es: 'Equipo Equipado',
  },
  'Talk to the Combat Instructor, open the Worn Equipment tab, and equip your Bronze Dagger.': {
    'pt-BR': 'Fale com o Combat Instructor, abra a aba de Equipamento e equipe sua Bronze Dagger.',
    es: 'Habla con el Combat Instructor, abre la pestaña de Equipo y equipa tu Bronze Dagger.',
  },
  'Sword, Shield & Styles': {
    'pt-BR': 'Espada, Escudo e Estilos',
    es: 'Espada, Escudo y Estilos',
  },
  'Talk to the Combat Instructor for a Bronze Sword and Wooden Shield, equip them, and view the Combat Options tab.': {
    'pt-BR': 'Fale com o Combat Instructor para receber uma Bronze Sword e um Wooden Shield, equipe-os e abra a aba de Opções de Combate.',
    es: 'Habla con el Combat Instructor para recibir una Bronze Sword y un Wooden Shield, equípalos y mira la pestaña de Opciones de Combate.',
  },
  'Melee Combat': {
    'pt-BR': 'Combate Corpo a Corpo',
    es: 'Combate Cuerpo a Cuerpo',
  },
  'Enter the Rat Cage gate and slay a Giant Rat with Melee, then return to the Combat Instructor.': {
    'pt-BR': 'Entre pelo portão da jaula dos ratos e derrote um Giant Rat no corpo a corpo, depois volte ao Combat Instructor.',
    es: 'Entra por la puerta de la jaula de ratas y derrota a un Giant Rat cuerpo a cuerpo, luego regresa con el Combat Instructor.',
  },
  'Ranged Safespotting': {
    'pt-BR': 'Combate à Distância',
    es: 'Combate a Distancia',
  },
  'Equip your Shortbow and Bronze Arrows, shoot a Giant Rat from OUTSIDE the cage fence, then climb the exit ladder.': {
    'pt-BR': 'Equipe seu Shortbow e suas Bronze Arrows, acerte um Giant Rat do lado de FORA da cerca da jaula e depois suba pela escada de saída.',
    es: 'Equipa tu Shortbow y tus Bronze Arrows, dispara a un Giant Rat desde FUERA de la cerca de la jaula y luego sube por la escalera de salida.',
  },
  'Banking & Account Guide': {
    'pt-BR': 'Banco e Account Guide',
    es: 'Banco y Account Guide',
  },
  'Click a Bank Booth to inspect your 400-slot Bank, then pass the east door and talk to the Account Guide.': {
    'pt-BR': 'Clique em um Bank Booth para conferir seu Banco de 400 espaços, depois passe pela porta leste e fale com o Account Guide.',
    es: 'Haz clic en un Bank Booth para revisar tu Banco de 400 espacios, luego cruza la puerta este y habla con el Account Guide.',
  },
  'To the Chapel': {
    'pt-BR': 'Rumo à Capela',
    es: 'Hacia la Capilla',
  },
  'Exit the Bank building south and walk to the Prayer Chapel.': {
    'pt-BR': 'Saia do prédio do Banco pelo sul e caminhe até a Capela de Oração.',
    es: 'Sal del edificio del Banco por el sur y camina hasta la Capilla de Oración.',
  },
  'Prayer & Friends': {
    'pt-BR': 'Oração e Amigos',
    es: 'Oración y Amigos',
  },
  'Talk to Brother Brace, inspect both the Prayer and Friends tabs, then exit via the south-west chapel door.': {
    'pt-BR': 'Fale com Brother Brace, confira as abas de Oração e Amigos e depois saia pela porta sudoeste da capela.',
    es: 'Habla con Brother Brace, revisa las pestañas de Oración y Amigos y luego sal por la puerta suroeste de la capilla.',
  },
  'Magic & Wind Strike': {
    'pt-BR': 'Magia e Wind Strike',
    es: 'Magia y Wind Strike',
  },
  'Talk to the Magic Instructor, open the Magic Spellbook, and cast Wind Strike on a Chicken across the fence!': {
    'pt-BR': 'Fale com o Magic Instructor, abra o Livro de Magias e lance Wind Strike em um Chicken atrás da cerca!',
    es: 'Habla con el Magic Instructor, abre el Libro de Hechizos y ¡lanza Wind Strike a un Chicken al otro lado de la cerca!',
  },
  'Welcome to Gielinor!': {
    'pt-BR': 'Bem-vindo a Gielinor!',
    es: '¡Bienvenido a Gielinor!',
  },
  'Tutorial Island complete! Explore the massive 1024x1024 F2P Gielinor continent, train 13+ skills, complete 12 classic quests, dig up Clue Scrolls, and trade at the Grand Exchange.': {
    'pt-BR': 'Tutorial Island concluída! Explore o imenso continente F2P de Gielinor, treine suas perícias, conclua missões clássicas, desenterre Clue Scrolls e negocie no Grand Exchange.',
    es: '¡Tutorial Island completada! Explora el inmenso continente F2P de Gielinor, entrena tus habilidades, completa misiones clásicas, desentierra Clue Scrolls y comercia en el Grand Exchange.',
  },

  // ==========================================================================
  // TUTORIAL ISLAND — ALL DIALOGUES, OPTIONS, HINTS & CHAT (`tutorial.ts`)
  // ==========================================================================
  '(If your fire went out, chop another tree and light a new fire!)': {
    'pt-BR': '(Se a sua fogueira apagou, corte outra árvore e acenda uma nova fogueira!)',
    es: '(Si tu fogata se apagó, ¡tala otro árbol y enciende una nueva fogata!)',
  },
  'A fine Bronze Bar indeed! Now let us turn it into a weapon.': {
    'pt-BR': 'Uma bela Bronze Bar, sem dúvida! Agora vamos transformá-la em uma arma.',
    es: '¡Una excelente Bronze Bar! Ahora convirtámosla en un arma.',
  },
  'A friend in need is a friend indeed! Add allies to your Friends List or mute pests with your Ignore List.': {
    'pt-BR': 'Amigo nas horas difíceis é amigo de verdade! Adicione aliados à sua Lista de Amigos ou silencie incômodos na sua Lista de Ignorados.',
    es: '¡En la necesidad se conoce al amigo! Añade aliados a tu Lista de Amigos o silencia a los molestos con tu Lista de Ignorados.',
  },
  'Ah! Welcome, welcome! I am the Master Chef.': {
    'pt-BR': 'Ah! Bem-vindo, bem-vindo! Eu sou o Master Chef.',
    es: '¡Ah! ¡Bienvenido, bienvenido! Soy el Master Chef.',
  },
  'Ah, welcome! I am here to tell you all about Quests.': {
    'pt-BR': 'Ah, bem-vindo! Estou aqui para lhe contar tudo sobre Missões.',
    es: '¡Ah, bienvenido! Estoy aquí para contarte todo sobre las Misiones.',
  },
  'Are you ready for me to teleport you to Lumbridge on the mainland of Gielinor?': {
    'pt-BR': 'Você está pronto para que eu o teleporte para Lumbridge, no continente de Gielinor?',
    es: '¿Estás listo para que te teletransporte a Lumbridge, en el continente de Gielinor?',
  },
  'Are you sure you want to skip Tutorial Island?': {
    'pt-BR': 'Tem certeza de que deseja pular Tutorial Island?',
    es: '¿Estás seguro de que quieres omitir Tutorial Island?',
  },
  'As you train skills, your levels rise and unlock stronger gear and resources.': {
    'pt-BR': 'Conforme você treina perícias, seus níveis sobem e desbloqueiam equipamentos e recursos mais fortes.',
    es: 'A medida que entrenas habilidades, tus niveles suben y desbloquean equipo y recursos más fuertes.',
  },
  'Before we talk, please click a Bank Booth in the next room to inspect your 400-slot Bank!': {
    'pt-BR': 'Antes de conversarmos, clique em um Bank Booth na sala ao lado para conferir seu Banco de 400 espaços!',
    es: 'Antes de hablar, ¡haz clic en un Bank Booth en la sala de al lado para revisar tu Banco de 400 espacios!',
  },
  'Before you swing a pickaxe, you should learn to tell rocks apart.': {
    'pt-BR': 'Antes de empunhar uma picareta, você deve aprender a diferenciar as rochas.',
    es: 'Antes de blandir un pico, debes aprender a diferenciar las rocas.',
  },
  'Blessings upon you, traveller. I am Brother Brace.': {
    'pt-BR': 'Bênçãos sobre você, viajante. Eu sou Brother Brace.',
    es: 'Bendiciones para ti, viajero. Soy Brother Brace.',
  },
  'Bullseye! Climb the exit ladder in the south-east corner of the cavern.': {
    'pt-BR': 'Na mosca! Suba pela escada de saída no canto sudeste da caverna.',
    es: '¡En el blanco! Sube por la escalera de salida en la esquina sureste de la caverna.',
  },
  'Bury bones from fallen foes to train Prayer, and pray at any Church Altar to recharge your points.': {
    'pt-BR': 'Enterre ossos de inimigos derrotados para treinar Oração e reze em qualquer Altar de igreja para recarregar seus pontos.',
    es: 'Entierra huesos de enemigos caídos para entrenar Oración y reza en cualquier Altar de iglesia para recargar tus puntos.',
  },
  'Cast Wind Strike from your Spellbook on a Chicken across the fence!': {
    'pt-BR': 'Lance Wind Strike do seu Livro de Magias em um Chicken atrás da cerca!',
    es: '¡Lanza Wind Strike desde tu Libro de Hechizos a un Chicken al otro lado de la cerca!',
  },
  'Chop down a Tree to collect Logs.': {
    'pt-BR': 'Corte uma árvore para coletar Logs.',
    es: 'Tala un árbol para recolectar Logs.',
  },
  'Click a Bank Booth to inspect your 400-slot Bank.': {
    'pt-BR': 'Clique em um Bank Booth para conferir seu Banco de 400 espaços.',
    es: 'Haz clic en un Bank Booth para revisar tu Banco de 400 espacios.',
  },
  'Click a Bank Booth to inspect your Bank before speaking to the Account Guide.': {
    'pt-BR': 'Clique em um Bank Booth para conferir seu Banco antes de falar com o Account Guide.',
    es: 'Haz clic en un Bank Booth para revisar tu Banco antes de hablar con el Account Guide.',
  },
  'Click on the flashing wrench icon in your interface, then speak to me again.': {
    'pt-BR': 'Clique no ícone piscante de chave inglesa na sua interface e depois fale comigo novamente.',
    es: 'Haz clic en el icono parpadeante de llave inglesa en tu interfaz y luego vuelve a hablar conmigo.',
  },
  'Click the Anvil (or use your Bronze Bar on it) and forge a Bronze Dagger!': {
    'pt-BR': 'Clique na bigorna (ou use sua Bronze Bar nela) e forje uma Bronze Dagger!',
    es: '¡Haz clic en el yunque (o usa tu Bronze Bar en él) y forja una Bronze Dagger!',
  },
  'Click the Fishing Spot at the pond to catch Raw Shrimps, then Use them on a fire to cook them.': {
    'pt-BR': 'Clique no Fishing Spot do lago para pescar Raw Shrimps e depois use-os em uma fogueira para cozinhá-los.',
    es: 'Haz clic en el Fishing Spot del estanque para pescar Raw Shrimps y luego úsalos en una fogata para cocinarlos.',
  },
  'Click the Net Fishing Spot to catch Raw Shrimps.': {
    'pt-BR': 'Clique no Net Fishing Spot para pescar Raw Shrimps.',
    es: 'Haz clic en el Net Fishing Spot para pescar Raw Shrimps.',
  },
  'Click the flashing Combat Options tab to inspect attack styles.': {
    'pt-BR': 'Clique na aba piscante de Opções de Combate para ver os estilos de ataque.',
    es: 'Haz clic en la pestaña parpadeante de Opciones de Combate para revisar los estilos de ataque.',
  },
  'Click the flashing Friends tab, then speak to Brother Brace again.': {
    'pt-BR': 'Clique na aba piscante de Amigos e depois fale com Brother Brace novamente.',
    es: 'Haz clic en la pestaña parpadeante de Amigos y luego vuelve a hablar con Brother Brace.',
  },
  'Click the flashing Magic Spellbook tab in your interface, then speak to me again.': {
    'pt-BR': 'Clique na aba piscante do Livro de Magias na sua interface e depois fale comigo novamente.',
    es: 'Haz clic en la pestaña parpadeante del Libro de Hechizos en tu interfaz y luego vuelve a hablar conmigo.',
  },
  'Click the flashing Magic Spellbook tab, then speak to the Magic Instructor.': {
    'pt-BR': 'Clique na aba piscante do Livro de Magias e depois fale com o Magic Instructor.',
    es: 'Haz clic en la pestaña parpadeante del Libro de Hechizos y luego habla con el Magic Instructor.',
  },
  'Click the flashing Prayer tab, then speak to Brother Brace again.': {
    'pt-BR': 'Clique na aba piscante de Oração e depois fale com Brother Brace novamente.',
    es: 'Haz clic en la pestaña parpadeante de Oración y luego vuelve a hablar con Brother Brace.',
  },
  'Click the flashing Quests tab in your interface to view your Quest Journal, then talk to me again.': {
    'pt-BR': 'Clique na aba piscante de Missões na sua interface para ver seu Diário de Missões e depois fale comigo novamente.',
    es: 'Haz clic en la pestaña parpadeante de Misiones en tu interfaz para ver tu Diario de Misiones y luego vuelve a hablar conmigo.',
  },
  'Click the flashing Quests tab to open your Quest Journal.': {
    'pt-BR': 'Clique na aba piscante de Missões para abrir seu Diário de Missões.',
    es: 'Haz clic en la pestaña parpadeante de Misiones para abrir tu Diario de Misiones.',
  },
  'Click the flashing Settings wrench icon first.': {
    'pt-BR': 'Clique primeiro no ícone piscante de chave inglesa (Opções).',
    es: 'Haz clic primero en el icono parpadeante de llave inglesa (Ajustes).',
  },
  'Click the flashing Settings wrench icon in your interface.': {
    'pt-BR': 'Clique no ícone piscante de chave inglesa (Opções) na sua interface.',
    es: 'Haz clic en el icono parpadeante de llave inglesa (Ajustes) en tu interfaz.',
  },
  'Click the flashing Skills tab to view your stats.': {
    'pt-BR': 'Clique na aba piscante de Perícias para ver seus atributos.',
    es: 'Haz clic en la pestaña parpadeante de Habilidades para ver tus estadísticas.',
  },
  'Click the flashing Worn Equipment tab.': {
    'pt-BR': 'Clique na aba piscante de Equipamento.',
    es: 'Haz clic en la pestaña parpadeante de Equipo.',
  },
  'Climb down the ladder inside the Quest Guide house to enter the cavern.': {
    'pt-BR': 'Desça pela escada dentro da casa do Quest Guide para entrar na caverna.',
    es: 'Baja por la escalera dentro de la casa del Quest Guide para entrar a la caverna.',
  },
  'Climb down the ladder to begin your Mining and Smithing training!': {
    'pt-BR': 'Desça pela escada para começar seu treinamento de Mineração e Metalurgia!',
    es: '¡Baja por la escalera para comenzar tu entrenamiento de Minería y Herrería!',
  },
  'Climb the exit ladder in the south-east corner of the cavern.': {
    'pt-BR': 'Suba pela escada de saída no canto sudeste da caverna.',
    es: 'Sube por la escalera de salida en la esquina sureste de la caverna.',
  },
  'Close the bank, pass the east door, and talk to the Account Guide.': {
    'pt-BR': 'Feche o banco, passe pela porta leste e fale com o Account Guide.',
    es: 'Cierra el banco, cruza la puerta este y habla con el Account Guide.',
  },
  'Complete your woodcutting, firemaking, fishing, and cooking lessons before passing this gate.': {
    'pt-BR': 'Conclua suas lições de Corte de Lenha, Arte do Fogo, Pesca e Culinária antes de passar por este portão.',
    es: 'Completa tus lecciones de Tala, Fuego, Pesca y Cocina antes de cruzar esta puerta.',
  },
  'Continue Tutorial Island.': {
    'pt-BR': 'Continuar em Tutorial Island.',
    es: 'Continuar en Tutorial Island.',
  },
  'Cooking over a campfire is fine, but a real Range lets you bake fresh Bread!': {
    'pt-BR': 'Cozinhar em uma fogueira quebra o galho, mas um fogão de verdade permite assar Bread fresquinho!',
    es: 'Cocinar en una fogata está bien, ¡pero una cocina de verdad te permite hornear Bread recién hecho!',
  },
  'Delicious! Toggle Run ON (or open the Emotes tab), then exit the west kitchen door.': {
    'pt-BR': 'Delicioso! Ative a Corrida (ou abra a aba Gestos) e depois saia pela porta oeste da cozinha.',
    es: '¡Delicioso! Activa Correr (o abre la pestaña Gestos) y luego sal por la puerta oeste de la cocina.',
  },
  'Enjoy your freshly baked bread, young adventurer!': {
    'pt-BR': 'Aproveite seu pão recém-assado, jovem aventureiro!',
    es: '¡Disfruta de tu pan recién horneado, joven aventurero!',
  },
  'Equip your Bronze Dagger from your Inventory.': {
    'pt-BR': 'Equipe sua Bronze Dagger pela Mochila.',
    es: 'Equipa tu Bronze Dagger desde tu Mochila.',
  },
  'Equip your Shortbow and Bronze Arrows and defeat a Giant Rat from outside the cage fence!': {
    'pt-BR': 'Equipe seu Shortbow e suas Bronze Arrows e derrote um Giant Rat do lado de fora da cerca da jaula!',
    es: '¡Equipa tu Shortbow y tus Bronze Arrows y derrota a un Giant Rat desde fuera de la cerca de la jaula!',
  },
  'Equip your Shortbow and Bronze Arrows and shoot a Giant Rat from OUTSIDE the cage fence.': {
    'pt-BR': 'Equipe seu Shortbow e suas Bronze Arrows e acerte um Giant Rat do lado de FORA da cerca da jaula.',
    es: 'Equipa tu Shortbow y tus Bronze Arrows y dispara a un Giant Rat desde FUERA de la cerca de la jaula.',
  },
  'Excellent spellcasting! Talk to the Magic Instructor to travel to Lumbridge.': {
    'pt-BR': 'Excelente conjuração! Fale com o Magic Instructor para viajar até Lumbridge.',
    es: '¡Excelente lanzamiento! Habla con el Magic Instructor para viajar a Lumbridge.',
  },
  'Exit the Bank building south and walk to Brother Brace in the Chapel.': {
    'pt-BR': 'Saia do prédio do Banco pelo sul e caminhe até Brother Brace na Capela.',
    es: 'Sal del edificio del Banco por el sur y camina hasta Brother Brace en la Capilla.',
  },
  'Exit the south door and head over to Brother Brace in the Chapel!': {
    'pt-BR': 'Saia pela porta sul e vá falar com Brother Brace na Capela!',
    es: '¡Sal por la puerta sur y ve a ver a Brother Brace en la Capilla!',
  },
  'Exit the west chapel door and follow the path south-east to meet the Magic Instructor!': {
    'pt-BR': 'Saia pela porta oeste da capela e siga o caminho para o sudeste até encontrar o Magic Instructor!',
    es: '¡Sal por la puerta oeste de la capilla y sigue el camino hacia el sureste para conocer al Magic Instructor!',
  },
  "Exit through the west kitchen door and follow the north trail to the Quest Guide's house.": {
    'pt-BR': 'Saia pela porta oeste da cozinha e siga a trilha ao norte até a casa do Quest Guide.',
    es: 'Sal por la puerta oeste de la cocina y sigue el sendero hacia el norte hasta la casa del Quest Guide.',
  },
  'Farewell, adventurer!': {
    'pt-BR': 'Adeus, aventureiro!',
    es: '¡Hasta pronto, aventurero!',
  },
  'Finish baking bread with the Master Chef before leaving the kitchen.': {
    'pt-BR': 'Termine de assar o pão com o Master Chef antes de sair da cozinha.',
    es: 'Termina de hornear pan con el Master Chef antes de salir de la cocina.',
  },
  'Finish baking bread with the Master Chef before speaking with me!': {
    'pt-BR': 'Termine de assar o pão com o Master Chef antes de falar comigo!',
    es: '¡Termina de hornear pan con el Master Chef antes de hablar conmigo!',
  },
  'Finish forging your Bronze Dagger with the Mining Instructor first!': {
    'pt-BR': 'Termine de forjar sua Bronze Dagger com o Mining Instructor primeiro!',
    es: '¡Termina primero de forjar tu Bronze Dagger con el Mining Instructor!',
  },
  'Finish prospecting, mining, smelting, and smithing a Bronze Dagger first.': {
    'pt-BR': 'Termine de analisar, minerar, fundir e forjar uma Bronze Dagger primeiro.',
    es: 'Termina primero de prospeccionar, minar, fundir y forjar una Bronze Dagger.',
  },
  'Finish speaking with Brother Brace at the Chapel first!': {
    'pt-BR': 'Termine de falar com Brother Brace na Capela primeiro!',
    es: '¡Termina primero de hablar con Brother Brace en la Capilla!',
  },
  'Finish speaking with Brother Brace before leaving the chapel.': {
    'pt-BR': 'Termine de falar com Brother Brace antes de sair da capela.',
    es: 'Termina de hablar con Brother Brace antes de salir de la capilla.',
  },
  'Finish speaking with the Gielinor Guide before starting survival training!': {
    'pt-BR': 'Termine de falar com o Gielinor Guide antes de começar o treinamento de sobrevivência!',
    es: '¡Termina de hablar con el Gielinor Guide antes de empezar el entrenamiento de supervivencia!',
  },
  'Finish your cavern training before visiting the Bank office!': {
    'pt-BR': 'Termine seu treinamento na caverna antes de visitar o escritório do Banco!',
    es: '¡Termina tu entrenamiento en la caverna antes de visitar la oficina del Banco!',
  },
  'Finish your lessons with the Survival Expert before entering my kitchen!': {
    'pt-BR': 'Termine suas lições com a Survival Expert antes de entrar na minha cozinha!',
    es: '¡Termina tus lecciones con la Survival Expert antes de entrar en mi cocina!',
  },
  'First, chop down one of the Trees nearby to get Logs.': {
    'pt-BR': 'Primeiro, corte uma das árvores próximas para conseguir Logs.',
    es: 'Primero, tala uno de los árboles cercanos para conseguir Logs.',
  },
  'First, click the flashing Worn Equipment tab and wield your Bronze Dagger!': {
    'pt-BR': 'Primeiro, clique na aba piscante de Equipamento e empunhe sua Bronze Dagger!',
    es: '¡Primero, haz clic en la pestaña parpadeante de Equipo y empuña tu Bronze Dagger!',
  },
  'Follow the south-east path and talk to the Magic Instructor.': {
    'pt-BR': 'Siga o caminho para o sudeste e fale com o Magic Instructor.',
    es: 'Sigue el camino hacia el sureste y habla con el Magic Instructor.',
  },
  'Go in peace! The Magic Instructor awaits along the south-east coastal path.': {
    'pt-BR': 'Vá em paz! O Magic Instructor o aguarda pelo caminho costeiro ao sudeste.',
    es: '¡Ve en paz! El Magic Instructor te espera por el camino costero hacia el sureste.',
  },
  'Good choice! Click the flashing Settings wrench icon in your interface, then talk to me again.': {
    'pt-BR': 'Boa escolha! Clique no ícone piscante de chave inglesa (Opções) na sua interface e depois fale comigo novamente.',
    es: '¡Buena elección! Haz clic en el icono parpadeante de llave inglesa (Ajustes) en tu interfaz y luego vuelve a hablar conmigo.',
  },
  'Good day, newcomer! I am Terrova, the Magic Instructor — your final stop on Tutorial Island.': {
    'pt-BR': 'Bom dia, recém-chegado! Eu sou Terrova, o Magic Instructor — sua última parada em Tutorial Island.',
    es: '¡Buen día, recién llegado! Soy Terrova, el Magic Instructor — tu última parada en Tutorial Island.',
  },
  'Good eye! Here, take this Bronze Pickaxe.': {
    'pt-BR': 'Bom olho! Aqui, pegue este Bronze Pickaxe.',
    es: '¡Buen ojo! Toma, lleva este Bronze Pickaxe.',
  },
  'Good! A dagger is quick, but a sword and shield will keep you alive.': {
    'pt-BR': 'Muito bem! Uma adaga é rápida, mas uma espada e um escudo vão mantê-lo vivo.',
    es: '¡Bien! Una daga es rápida, pero una espada y un escudo te mantendrán con vida.',
  },
  'Great! Now talk to the Gielinor Guide again to continue.': {
    'pt-BR': 'Ótimo! Agora fale novamente com o Gielinor Guide para continuar.',
    es: '¡Genial! Ahora habla de nuevo con el Gielinor Guide para continuar.',
  },
  'Great! Speak to the Combat Instructor again to receive a Bronze Sword and Wooden Shield.': {
    'pt-BR': 'Ótimo! Fale novamente com o Combat Instructor para receber uma Bronze Sword e um Wooden Shield.',
    es: '¡Genial! Habla de nuevo con el Combat Instructor para recibir una Bronze Sword y un Wooden Shield.',
  },
  'Greetings! I see you are a new arrival to the world of Gielinor.': {
    'pt-BR': 'Saudações! Vejo que você acabou de chegar ao mundo de Gielinor.',
    es: '¡Saludos! Veo que eres un recién llegado al mundo de Gielinor.',
  },
  'Head east through the cavern gate to continue your combat training!': {
    'pt-BR': 'Siga para o leste pelo portão da caverna para continuar seu treinamento de combate!',
    es: '¡Dirígete al este por la puerta de la caverna para continuar tu entrenamiento de combate!',
  },
  'Hello there, newcomer! My name is Brynna, the Survival Expert.': {
    'pt-BR': 'Olá, novato! Meu nome é Brynna, a Survival Expert.',
    es: '¡Hola, novato! Mi nombre es Brynna, la Survival Expert.',
  },
  'Hello! I am the Account Guide. Your Bank safely stores up to 400 stacks of items and is accessible across every bank in Gielinor.': {
    'pt-BR': 'Olá! Eu sou o Account Guide. Seu Banco guarda com segurança até 400 pilhas de itens e pode ser acessado em qualquer banco de Gielinor.',
    es: '¡Hola! Soy el Account Guide. Tu Banco guarda con seguridad hasta 400 pilas de objetos y es accesible desde cualquier banco de Gielinor.',
  },
  'Here are 5 Air Runes and 5 Mind Runes to get you started!': {
    'pt-BR': 'Aqui estão 5 Air Runes e 5 Mind Runes para você começar!',
    es: '¡Aquí tienes 5 Air Runes y 5 Mind Runes para empezar!',
  },
  'Hi there! You must be new around here — I am Dezzick, the Mining Instructor.': {
    'pt-BR': 'Oi! Você deve ser novo por aqui — eu sou Dezzick, o Mining Instructor.',
    es: '¡Hola! Debes ser nuevo por aquí — soy Dezzick, el Mining Instructor.',
  },
  'Hi! My name is Vannaka, the Combat Instructor.': {
    'pt-BR': 'Olá! Meu nome é Vannaka, o Combat Instructor.',
    es: '¡Hola! Mi nombre es Vannaka, el Combat Instructor.',
  },
  'I am going to teach you how to survive in the wild: chopping trees, lighting fires, fishing, and cooking.': {
    'pt-BR': 'Vou ensinar você a sobreviver na natureza: cortar árvores, acender fogueiras, pescar e cozinhar.',
    es: 'Voy a enseñarte a sobrevivir en la naturaleza: talar árboles, encender fogatas, pescar y cocinar.',
  },
  "Let's begin the tutorial!": {
    'pt-BR': 'Vamos começar o tutorial!',
    es: '¡Comencemos el tutorial!',
  },
  'Looks like you misplaced your tools — here is a spare set!': {
    'pt-BR': 'Parece que você perdeu suas ferramentas — aqui vai um conjunto reserva!',
    es: 'Parece que extraviaste tus herramientas — ¡aquí tienes un juego de repuesto!',
  },
  'Magnificent bread! Toggle Run ON (or try the Emotes tab), then leave through the west door to find the Quest Guide.': {
    'pt-BR': 'Pão magnífico! Ative a Corrida (ou experimente a aba Gestos) e saia pela porta oeste para encontrar o Quest Guide.',
    es: '¡Pan magnífico! Activa Correr (o prueba la pestaña Gestos) y luego sal por la puerta oeste para buscar al Quest Guide.',
  },
  'Magnificent! You have completed every lesson on Tutorial Island.': {
    'pt-BR': 'Magnífico! Você concluiu todas as lições em Tutorial Island.',
    es: '¡Magnífico! Has completado todas las lecciones de Tutorial Island.',
  },
  'Mine 1 Copper Ore from the Copper rocks.': {
    'pt-BR': 'Minere 1 Copper Ore nas rochas de Copper.',
    es: 'Mina 1 Copper Ore de las rocas de Copper.',
  },
  'Mine 1 Tin Ore and 1 Copper Ore from the rocks in this cavern!': {
    'pt-BR': 'Minere 1 Tin Ore e 1 Copper Ore nas rochas desta caverna!',
    es: '¡Mina 1 Tin Ore y 1 Copper Ore de las rocas de esta caverna!',
  },
  'Mine 1 Tin Ore from the Tin rocks.': {
    'pt-BR': 'Minere 1 Tin Ore nas rochas de Tin.',
    es: 'Mina 1 Tin Ore de las rocas de Tin.',
  },
  'My job is to welcome all new visitors. Would you like to learn the ropes on Tutorial Island?': {
    'pt-BR': 'Meu trabalho é dar as boas-vindas a todos os novos visitantes. Gostaria de aprender o básico em Tutorial Island?',
    es: 'Mi trabajo es dar la bienvenida a todos los nuevos visitantes. ¿Te gustaría aprender lo básico en Tutorial Island?',
  },
  'Nice Bronze Bar! Talk to the Mining Instructor again to receive a Hammer.': {
    'pt-BR': 'Bela Bronze Bar! Fale novamente com o Mining Instructor para receber um Hammer.',
    es: '¡Buena Bronze Bar! Habla de nuevo con el Mining Instructor para recibir un Hammer.',
  },
  'No, I want to play Tutorial Island.': {
    'pt-BR': 'Não, eu quero jogar Tutorial Island.',
    es: 'No, quiero jugar Tutorial Island.',
  },
  'Not just yet, let me look around.': {
    'pt-BR': 'Ainda não, deixe-me dar uma olhada por aqui.',
    es: 'Todavía no, déjame mirar un poco más.',
  },
  'Now click the flashing Friends List tab so you can keep in touch with fellow adventurers, then talk to me once more.': {
    'pt-BR': 'Agora clique na aba piscante de Lista de Amigos para manter contato com outros aventureiros e depois fale comigo mais uma vez.',
    es: 'Ahora haz clic en la pestaña parpadeante de Lista de Amigos para mantenerte en contacto con otros aventureros y luego háblame una vez más.',
  },
  'Now climb down the ladder in the corner of this house to meet the Mining Instructor.': {
    'pt-BR': 'Agora desça pela escada no canto desta casa para conhecer o Mining Instructor.',
    es: 'Ahora baja por la escalera en la esquina de esta casa para conocer al Mining Instructor.',
  },
  'Now open the east door and head outside to meet the Survival Expert!': {
    'pt-BR': 'Agora abra a porta leste e saia para encontrar a Survival Expert!',
    es: '¡Ahora abre la puerta este y sal afuera para conocer a la Survival Expert!',
  },
  'Now pass through the east partition door and speak with the Account Guide.': {
    'pt-BR': 'Agora passe pela porta divisória leste e fale com o Account Guide.',
    es: 'Ahora cruza la puerta divisoria este y habla con el Account Guide.',
  },
  'Now speak to the Quest Guide again to unlock the cavern ladder.': {
    'pt-BR': 'Agora fale novamente com o Quest Guide para liberar a escada da caverna.',
    es: 'Ahora habla de nuevo con el Quest Guide para desbloquear la escalera de la caverna.',
  },
  'Now take this Small Fishing Net, catch some Raw Shrimps from the pond, and cook them on a fire!': {
    'pt-BR': 'Agora pegue esta Small Fishing Net, pesque alguns Raw Shrimps no lago e cozinhe-os em uma fogueira!',
    es: '¡Ahora toma esta Small Fishing Net, pesca algunos Raw Shrimps en el estanque y cocínalos en una fogata!',
  },
  'Now use your Bread Dough on the Cooking Range to bake Bread!': {
    'pt-BR': 'Agora use seu Bread Dough no Cooking Range para assar Bread!',
    es: '¡Ahora usa tu Bread Dough en el Cooking Range para hornear Bread!',
  },
  'Now use your Raw Shrimps on your fire (or light a fresh fire) to cook them!': {
    'pt-BR': 'Agora use seus Raw Shrimps na sua fogueira (ou acenda uma nova) para cozinhá-los!',
    es: '¡Ahora usa tus Raw Shrimps en tu fogata (o enciende una nueva) para cocinarlos!',
  },
  'Now use your Tinderbox on the Logs to light a fire!': {
    'pt-BR': 'Agora use seu Tinderbox nos Logs para acender uma fogueira!',
    es: '¡Ahora usa tu Tinderbox en los Logs para encender una fogata!',
  },
  'Okay, I will check Settings.': {
    'pt-BR': 'Certo, vou conferir as Opções.',
    es: 'De acuerdo, revisaré los Ajustes.',
  },
  'Once forged, pass through the eastern gate to meet the Combat Instructor.': {
    'pt-BR': 'Depois de forjar, atravesse o portão leste para conhecer o Combat Instructor.',
    es: 'Una vez forjada, cruza la puerta este para conocer al Combat Instructor.',
  },
  'Once you slay one with Ranged, climb the ladder in the south-east corner to return to the surface.': {
    'pt-BR': 'Assim que derrotar um à Distância, suba pela escada no canto sudeste para voltar à superfície.',
    es: 'Una vez que derrotes a uno a Distancia, sube por la escalera en la esquina sureste para volver a la superficie.',
  },
  'Open and walk through the east door to leave the house.': {
    'pt-BR': 'Abra e atravesse a porta leste para sair da casa.',
    es: 'Abre y cruza la puerta este para salir de la casa.',
  },
  'Open the Rat Cage gate and slay a Giant Rat with Melee.': {
    'pt-BR': 'Abra o portão da jaula dos ratos e derrote um Giant Rat no corpo a corpo.',
    es: 'Abre la puerta de la jaula de ratas y derrota a un Giant Rat cuerpo a cuerpo.',
  },
  'Open the Rat Cage gate to the south, step inside, and slay a Giant Rat with Melee!': {
    'pt-BR': 'Abra o portão da jaula dos ratos ao sul, entre lá e derrote um Giant Rat no corpo a corpo!',
    es: '¡Abre la puerta de la jaula de ratas al sur, entra y derrota a un Giant Rat cuerpo a cuerpo!',
  },
  "Open the wooden gate west of the glade and enter the Master Chef's kitchen.": {
    'pt-BR': 'Abra o portão de madeira a oeste da clareira e entre na cozinha do Master Chef.',
    es: 'Abre la puerta de madera al oeste del claro y entra en la cocina del Master Chef.',
  },
  'Pass the east cavern gate and talk to the Combat Instructor.': {
    'pt-BR': 'Atravesse o portão leste da caverna e fale com o Combat Instructor.',
    es: 'Cruza la puerta este de la caverna y habla con el Combat Instructor.',
  },
  'Please click the flashing Settings wrench icon in your HUD first, then talk to me again.': {
    'pt-BR': 'Clique primeiro no ícone piscante de chave inglesa (Opções) no seu HUD e depois fale comigo novamente.',
    es: 'Haz clic primero en el icono parpadeante de llave inglesa (Ajustes) en tu interfaz y luego vuelve a hablar conmigo.',
  },
  'Prayer grants mighty combat buffs and protection against foes. Click the flashing Prayer tab, then speak to me again.': {
    'pt-BR': 'A Oração concede poderosos bônus de combate e proteção contra inimigos. Clique na aba piscante de Oração e depois fale comigo novamente.',
    es: 'La Oración otorga poderosas mejoras de combate y protección contra enemigos. Haz clic en la pestaña parpadeante de Oración y luego vuelve a hablar conmigo.',
  },
  'Remember: never share your password with anyone. Exit through the south door to visit Brother Brace at the Chapel!': {
    'pt-BR': 'Lembre-se: nunca compartilhe sua senha com ninguém. Saia pela porta sul para visitar Brother Brace na Capela!',
    es: 'Recuerda: nunca compartas tu contraseña con nadie. ¡Sal por la puerta sur para visitar a Brother Brace en la Capilla!',
  },
  'Return to me once you have defeated one.': {
    'pt-BR': 'Volte a falar comigo assim que tiver derrotado um.',
    es: 'Regresa conmigo cuando hayas derrotado a uno.',
  },
  'Return to the Combat Instructor for your Shortbow and Bronze Arrows.': {
    'pt-BR': 'Volte ao Combat Instructor para receber seu Shortbow e suas Bronze Arrows.',
    es: 'Regresa con el Combat Instructor para recibir tu Shortbow y tus Bronze Arrows.',
  },
  'Right-click Prospect on a Copper rock.': {
    'pt-BR': 'Clique com o botão direito e escolha Analisar em uma rocha de Copper.',
    es: 'Haz clic derecho y elige Prospeccionar en una roca de Copper.',
  },
  'Right-click Prospect on a Tin rock.': {
    'pt-BR': 'Clique com o botão direito e escolha Analisar em uma rocha de Tin.',
    es: 'Haz clic derecho y elige Prospeccionar en una roca de Tin.',
  },
  'Right-click and choose Prospect on both a Tin rock and a Copper rock nearby!': {
    'pt-BR': 'Clique com o botão direito e escolha Analisar em uma rocha de Tin e em uma rocha de Copper por perto!',
    es: '¡Haz clic derecho y elige Prospeccionar tanto en una roca de Tin como en una roca de Copper cercanas!',
  },
  'Select Wind Strike from your Spellbook and cast it on one of the Chickens across the pen fence, then speak to me again.': {
    'pt-BR': 'Selecione Wind Strike no seu Livro de Magias e lance em um dos Chickens atrás da cerca do cercado; depois fale comigo novamente.',
    es: 'Selecciona Wind Strike en tu Libro de Hechizos y lánzalo a uno de los Chickens al otro lado de la cerca del corral; luego vuelve a hablar conmigo.',
  },
  'Sharp shooting! Climb the exit ladder in the south-east corner of the cavern to reach the Bank.': {
    'pt-BR': 'Bela pontaria! Suba pela escada de saída no canto sudeste da caverna para chegar ao Banco.',
    es: '¡Buena puntería! Sube por la escalera de salida en la esquina sureste de la caverna para llegar al Banco.',
  },
  'Skip Tutorial Island (go straight to Lumbridge)': {
    'pt-BR': 'Pular Tutorial Island (ir direto para Lumbridge)',
    es: 'Omitir Tutorial Island (ir directo a Lumbridge)',
  },
  'Smelt your Tin and Copper ores into a Bronze Bar at the Furnace.': {
    'pt-BR': 'Funda seus minérios de Tin e Copper em uma Bronze Bar na fornalha.',
    es: 'Funde tus minerales de Tin y Copper en una Bronze Bar en el horno.',
  },
  'Speak to Brother Brace again to learn about Friends.': {
    'pt-BR': 'Fale com Brother Brace novamente para aprender sobre Amigos.',
    es: 'Habla de nuevo con Brother Brace para aprender sobre Amigos.',
  },
  'Speak to Brother Brace again.': {
    'pt-BR': 'Fale com Brother Brace novamente.',
    es: 'Habla de nuevo con Brother Brace.',
  },
  'Speak to Brother Brace once more to move on.': {
    'pt-BR': 'Fale com Brother Brace mais uma vez para seguir em frente.',
    es: 'Habla con Brother Brace una vez más para continuar.',
  },
  'Speak to Brother Brace to unlock the west chapel door.': {
    'pt-BR': 'Fale com Brother Brace para destrancar a porta oeste da capela.',
    es: 'Habla con Brother Brace para desbloquear la puerta oeste de la capilla.',
  },
  'Speak to the Account Guide before leaving the bank.': {
    'pt-BR': 'Fale com o Account Guide antes de sair do banco.',
    es: 'Habla con el Account Guide antes de salir del banco.',
  },
  'Speak to the Magic Instructor again to receive your first Runes!': {
    'pt-BR': 'Fale novamente com o Magic Instructor para receber suas primeiras runas!',
    es: '¡Habla de nuevo con el Magic Instructor para recibir tus primeras runas!',
  },
  'Speak to the Quest Guide again to unlock the cavern ladder.': {
    'pt-BR': 'Fale novamente com o Quest Guide para liberar a escada da caverna.',
    es: 'Habla de nuevo con el Quest Guide para desbloquear la escalera de la caverna.',
  },
  'Speak to the Survival Expert again to receive your Small Fishing Net.': {
    'pt-BR': 'Fale novamente com a Survival Expert para receber sua Small Fishing Net.',
    es: 'Habla de nuevo con la Survival Expert para recibir tu Small Fishing Net.',
  },
  'Speak with the Account Guide at the Bank before visiting the Chapel.': {
    'pt-BR': 'Fale com o Account Guide no Banco antes de visitar a Capela.',
    es: 'Habla con el Account Guide en el Banco antes de visitar la Capilla.',
  },
  'Speak with the Combat Instructor and equip your sword and shield first.': {
    'pt-BR': 'Fale com o Combat Instructor e equipe sua espada e escudo primeiro.',
    es: 'Habla primero con el Combat Instructor y equipa tu espada y escudo.',
  },
  'Speak with the Quest Guide upstairs first!': {
    'pt-BR': 'Fale primeiro com o Quest Guide lá em cima!',
    es: '¡Habla primero con el Quest Guide arriba!',
  },
  'Splendid! You can adjust roofs, audio, and display options in Settings anytime.': {
    'pt-BR': 'Esplêndido! Você pode ajustar telhados, áudio e opções de tela em Opções a qualquer momento.',
    es: '¡Espléndido! Puedes ajustar techos, audio y opciones de pantalla en Ajustes en cualquier momento.',
  },
  'Survival training complete! Open the wooden gate to the west.': {
    'pt-BR': 'Treinamento de sobrevivência concluído! Abra o portão de madeira a oeste.',
    es: '¡Entrenamiento de supervivencia completado! Abre la puerta de madera al oeste.',
  },
  'Survival training complete! Open the wooden gate west of the glade.': {
    'pt-BR': 'Treinamento de sobrevivência concluído! Abra o portão de madeira a oeste da clareira.',
    es: '¡Entrenamiento de supervivencia completado! Abre la puerta de madera al oeste del claro.',
  },
  'Take this Bronze Axe and Tinderbox!': {
    'pt-BR': 'Pegue este Bronze Axe e este Tinderbox!',
    es: '¡Toma este Bronze Axe y este Tinderbox!',
  },
  'Take this Bronze Sword and Wooden Shield, equip them both, and inspect your Combat Options tab!': {
    'pt-BR': 'Pegue esta Bronze Sword e este Wooden Shield, equipe ambos e confira sua aba de Opções de Combate!',
    es: '¡Toma esta Bronze Sword y este Wooden Shield, equípalos ambos y revisa tu pestaña de Opciones de Combate!',
  },
  'Take this Hammer and use your Bronze Bar on the Anvil to smith a Bronze Dagger!': {
    'pt-BR': 'Pegue este Hammer e use sua Bronze Bar na bigorna para forjar uma Bronze Dagger!',
    es: '¡Toma este Hammer y usa tu Bronze Bar en el yunque para forjar una Bronze Dagger!',
  },
  'Take this Pot of Flour and Bucket of Water. Combine them into Bread Dough, then bake it on my Range.': {
    'pt-BR': 'Pegue este Pot of Flour e este Bucket of Water. Combine-os para fazer Bread Dough e depois asse no meu fogão.',
    es: 'Toma este Pot of Flour y este Bucket of Water. Combínalos para hacer Bread Dough y luego hornéalo en mi cocina.',
  },
  'Take this Shortbow and 50 Bronze Arrows. Equip both and shoot a Giant Rat from OUTSIDE the cage fence!': {
    'pt-BR': 'Pegue este Shortbow e 50 Bronze Arrows. Equipe ambos e acerte um Giant Rat do lado de FORA da cerca da jaula!',
    es: '¡Toma este Shortbow y 50 Bronze Arrows. Equipa ambos y dispara a un Giant Rat desde FUERA de la cerca de la jaula!',
  },
  'Take your time! Talk to me whenever you are ready to leave for Lumbridge.': {
    'pt-BR': 'Sem pressa! Fale comigo quando estiver pronto para partir para Lumbridge.',
    es: '¡Tómate tu tiempo! Háblame cuando estés listo para partir hacia Lumbridge.',
  },
  'Talk to Brother Brace inside the Chapel.': {
    'pt-BR': 'Fale com Brother Brace dentro da Capela.',
    es: 'Habla con Brother Brace dentro de la Capilla.',
  },
  'Talk to the Combat Instructor for a Bronze Sword and Wooden Shield.': {
    'pt-BR': 'Fale com o Combat Instructor para receber uma Bronze Sword e um Wooden Shield.',
    es: 'Habla con el Combat Instructor para recibir una Bronze Sword y un Wooden Shield.',
  },
  'Talk to the Gielinor Guide again to continue.': {
    'pt-BR': 'Fale novamente com o Gielinor Guide para continuar.',
    es: 'Habla de nuevo con el Gielinor Guide para continuar.',
  },
  'Talk to the Gielinor Guide before leaving the house.': {
    'pt-BR': 'Fale com o Gielinor Guide antes de sair da casa.',
    es: 'Habla con el Gielinor Guide antes de salir de la casa.',
  },
  'Talk to the Gielinor Guide once more before exiting.': {
    'pt-BR': 'Fale com o Gielinor Guide mais uma vez antes de sair.',
    es: 'Habla con el Gielinor Guide una vez más antes de salir.',
  },
  'Talk to the Magic Instructor to receive Air and Mind runes.': {
    'pt-BR': 'Fale com o Magic Instructor para receber Air Runes e Mind Runes.',
    es: 'Habla con el Magic Instructor para recibir Air Runes y Mind Runes.',
  },
  'Talk to the Magic Instructor to teleport to Lumbridge!': {
    'pt-BR': 'Fale com o Magic Instructor para teleportar-se até Lumbridge!',
    es: '¡Habla con el Magic Instructor para teletransportarte a Lumbridge!',
  },
  'Talk to the Master Chef inside the kitchen.': {
    'pt-BR': 'Fale com o Master Chef dentro da cozinha.',
    es: 'Habla con el Master Chef dentro de la cocina.',
  },
  'Talk to the Mining Instructor to receive a Bronze Pickaxe.': {
    'pt-BR': 'Fale com o Mining Instructor para receber um Bronze Pickaxe.',
    es: 'Habla con el Mining Instructor para recibir un Bronze Pickaxe.',
  },
  'Talk to the Mining Instructor to receive a Hammer.': {
    'pt-BR': 'Fale com o Mining Instructor para receber um Hammer.',
    es: 'Habla con el Mining Instructor para recibir un Hammer.',
  },
  'Talk to the Mining Instructor.': {
    'pt-BR': 'Fale com o Mining Instructor.',
    es: 'Habla con el Mining Instructor.',
  },
  'Talk to the Quest Guide inside his house.': {
    'pt-BR': 'Fale com o Quest Guide dentro da casa dele.',
    es: 'Habla con el Quest Guide dentro de su casa.',
  },
  'Talk to the Quest Guide.': {
    'pt-BR': 'Fale com o Quest Guide.',
    es: 'Habla con el Quest Guide.',
  },
  'Talk to the Survival Expert again for a Small Fishing Net.': {
    'pt-BR': 'Fale novamente com a Survival Expert para receber uma Small Fishing Net.',
    es: 'Habla de nuevo con la Survival Expert para recibir una Small Fishing Net.',
  },
  'Thanks, I will head outside!': {
    'pt-BR': 'Obrigado, vou lá para fora!',
    es: '¡Gracias, saldré ahora!',
  },
  'The Master Chef gives you a Pot of Flour and a Bucket of Water.': {
    'pt-BR': 'O Master Chef lhe entrega um Pot of Flour e um Bucket of Water.',
    es: 'El Master Chef te entrega un Pot of Flour y un Bucket of Water.',
  },
  'The Mining Instructor hands you a Hammer. Smith a Bronze Dagger on the Anvil!': {
    'pt-BR': 'O Mining Instructor lhe entrega um Hammer. Forje uma Bronze Dagger na bigorna!',
    es: 'El Mining Instructor te entrega un Hammer. ¡Forja una Bronze Dagger en el yunque!',
  },
  'The Survival Expert hands you a Bronze Axe and a Tinderbox. Chop a Tree and light a Fire!': {
    'pt-BR': 'A Survival Expert lhe entrega um Bronze Axe e um Tinderbox. Corte uma árvore e acenda uma fogueira!',
    es: 'La Survival Expert te entrega un Bronze Axe y un Tinderbox. ¡Tala un árbol y enciende una fogata!',
  },
  'The Survival Expert hands you a Small Fishing Net. Net Raw Shrimps and cook them on your fire!': {
    'pt-BR': 'A Survival Expert lhe entrega uma Small Fishing Net. Pesque Raw Shrimps e cozinhe-os na sua fogueira!',
    es: 'La Survival Expert te entrega una Small Fishing Net. ¡Pesca Raw Shrimps y cocínalos en tu fogata!',
  },
  "The west kitchen door is now unlocked! Exit and follow the north trail to the Quest Guide's house.": {
    'pt-BR': 'A porta oeste da cozinha foi destrancada! Saia e siga a trilha ao norte até a casa do Quest Guide.',
    es: '¡La puerta oeste de la cocina ya está desbloqueada! Sal y sigue el sendero hacia el norte hasta la casa del Quest Guide.',
  },
  'Then Use the Bread Dough on my Cooking Range to bake a loaf of Bread!': {
    'pt-BR': 'Depois use o Bread Dough no meu Cooking Range para assar um pão de Bread!',
    es: '¡Luego usa el Bread Dough en mi Cooking Range para hornear una hogaza de Bread!',
  },
  'Then Use your Tinderbox on the Logs in your Inventory to light a fire!': {
    'pt-BR': 'Depois use seu Tinderbox nos Logs na sua Mochila para acender uma fogueira!',
    es: '¡Luego usa tu Tinderbox en los Logs de tu Mochila para encender una fogata!',
  },
  'Toggle Run ON (or open the Emotes tab and perform an emote).': {
    'pt-BR': 'Ative a Corrida (ou abra a aba Gestos e faça um gesto).',
    es: 'Activa Correr (o abre la pestaña Gestos y realiza un gesto).',
  },
  'Toggle Run ON or open the Emotes tab before exiting through the west kitchen door.': {
    'pt-BR': 'Ative a Corrida ou abra a aba Gestos antes de sair pela porta oeste da cozinha.',
    es: 'Activa Correr o abre la pestaña Gestos antes de salir por la puerta oeste de la cocina.',
  },
  'Use the Pot of Flour on the Bucket of Water to make Bread Dough.': {
    'pt-BR': 'Use o Pot of Flour no Bucket of Water para fazer Bread Dough.',
    es: 'Usa el Pot of Flour en el Bucket of Water para hacer Bread Dough.',
  },
  'Use your Bread Dough on the Cooking Range to bake Bread.': {
    'pt-BR': 'Use seu Bread Dough no Cooking Range para assar Bread.',
    es: 'Usa tu Bread Dough en el Cooking Range para hornear Bread.',
  },
  'Use your Pot of Flour on your Bucket of Water to make Bread Dough.': {
    'pt-BR': 'Use seu Pot of Flour no seu Bucket of Water para fazer Bread Dough.',
    es: 'Usa tu Pot of Flour en tu Bucket of Water para hacer Bread Dough.',
  },
  'Use your Raw Shrimps on a fire to cook them.': {
    'pt-BR': 'Use seus Raw Shrimps em uma fogueira para cozinhá-los.',
    es: 'Usa tus Raw Shrimps en una fogata para cocinarlos.',
  },
  'Use your Tin Ore and Copper Ore at the Furnace to smelt a Bronze Bar, then talk to me again!': {
    'pt-BR': 'Use seu Tin Ore e Copper Ore na fornalha para fundir uma Bronze Bar e depois fale comigo novamente!',
    es: '¡Usa tu Tin Ore y Copper Ore en el horno para fundir una Bronze Bar y luego vuelve a hablar conmigo!',
  },
  'Use your Tinderbox on your Logs to light a fire.': {
    'pt-BR': 'Use seu Tinderbox nos seus Logs para acender uma fogueira.',
    es: 'Usa tu Tinderbox en tus Logs para encender una fogata.',
  },
  'Vannaka hands you a Shortbow and 50 Bronze Arrows. Shoot a Giant Rat from outside the fence!': {
    'pt-BR': 'Vannaka lhe entrega um Shortbow e 50 Bronze Arrows. Acerte um Giant Rat do lado de fora da cerca!',
    es: 'Vannaka te entrega un Shortbow y 50 Bronze Arrows. ¡Dispara a un Giant Rat desde fuera de la cerca!',
  },
  'Walk east and talk to the Survival Expert.': {
    'pt-BR': 'Caminhe para o leste e fale com a Survival Expert.',
    es: 'Camina hacia el este y habla con la Survival Expert.',
  },
  'Welcome to Lumbridge! You have graduated from Tutorial Island. Explore Gielinor, train 20 skills, complete 25 classic quests, and trade at the Grand Exchange!': {
    'pt-BR': 'Bem-vindo a Lumbridge! Você se formou em Tutorial Island. Explore Gielinor, treine 20 perícias, conclua 25 missões clássicas e negocie no Grand Exchange!',
    es: '¡Bienvenido a Lumbridge! Te has graduado de Tutorial Island. Explora Gielinor, entrena 20 habilidades, completa 25 misiones clásicas y comercia en el Grand Exchange!',
  },
  'Welcome to Lumbridge! You skipped Tutorial Island and received the standard adventurer starter kit.': {
    'pt-BR': 'Bem-vindo a Lumbridge! Você pulou Tutorial Island e recebeu o kit inicial padrão de aventureiro.',
    es: '¡Bienvenido a Lumbridge! Omitiste Tutorial Island y recibiste el equipo inicial estándar de aventurero.',
  },
  'Welcome to Open OldRune! Talk to the Gielinor Guide to begin your adventure.': {
    'pt-BR': 'Bem-vindo ao Open OldRune! Fale com o Gielinor Guide para começar sua aventura.',
    es: '¡Bienvenido a Open OldRune! Habla con el Gielinor Guide para comenzar tu aventura.',
  },
  'Welcome to the Tutorial Cavern! Talk to the Mining Instructor.': {
    'pt-BR': 'Bem-vindo à caverna de Tutorial Island! Fale com o Mining Instructor.',
    es: '¡Bienvenido a la caverna de Tutorial Island! Habla con el Mining Instructor.',
  },
  'Welcome to the Tutorial Island Bank! Click a Bank Booth to inspect your bank.': {
    'pt-BR': 'Bem-vindo ao Banco de Tutorial Island! Clique em um Bank Booth para conferir seu banco.',
    es: '¡Bienvenido al Banco de Tutorial Island! Haz clic en un Bank Booth para revisar tu banco.',
  },
  'Well done lighting that fire! Now click the flashing Skills tab to view your stats, then talk to me again.': {
    'pt-BR': 'Muito bem por acender essa fogueira! Agora clique na aba piscante de Perícias para ver seus atributos e depois fale comigo novamente.',
    es: '¡Bien hecho al encender esa fogata! Ahora haz clic en la pestaña parpadeante de Habilidades para ver tus estadísticas y luego vuelve a hablar conmigo.',
  },
  'Well done! Click the flashing Skills tab to check your Woodcutting and Firemaking levels.': {
    'pt-BR': 'Muito bem! Clique na aba piscante de Perícias para conferir seus níveis de Corte de Lenha e Arte do Fogo.',
    es: '¡Bien hecho! Haz clic en la pestaña parpadeante de Habilidades para revisar tus niveles de Tala y Fuego.',
  },
  'Well done! Now let us train Ranged combat.': {
    'pt-BR': 'Muito bem! Agora vamos treinar combate à Distância.',
    es: '¡Bien hecho! Ahora entrenemos el combate a Distancia.',
  },
  'Well fought! Exit the cage and talk to the Combat Instructor for Ranged gear.': {
    'pt-BR': 'Bela luta! Saia da jaula e fale com o Combat Instructor para receber equipamento de Distância.',
    es: '¡Bien luchado! Sal de la jaula y habla con el Combat Instructor para recibir equipo de Distancia.',
  },
  'Wield your Bronze Sword and Wooden Shield.': {
    'pt-BR': 'Empunhe sua Bronze Sword e seu Wooden Shield.',
    es: 'Empuña tu Bronze Sword y tu Wooden Shield.',
  },
  'Wonderful! First, let us take a look at your Settings menu.': {
    'pt-BR': 'Maravilha! Primeiro, vamos dar uma olhada no seu menu de Opções.',
    es: '¡Maravilloso! Primero, echemos un vistazo a tu menú de Ajustes.',
  },
  'Yes, send me straight to Lumbridge!': {
    'pt-BR': 'Sim, envie-me direto para Lumbridge!',
    es: '¡Sí, envíame directo a Lumbridge!',
  },
  'Yes, send me to the mainland!': {
    'pt-BR': 'Sim, envie-me para o continente!',
    es: '¡Sí, envíame al continente!',
  },
  'You already have your Bronze Pickaxe.': {
    'pt-BR': 'Você já tem seu Bronze Pickaxe.',
    es: 'Ya tienes tu Bronze Pickaxe.',
  },
  'You are ready for battle! Open the Rat Cage gate and slay a Giant Rat with Melee.': {
    'pt-BR': 'Você está pronto para a batalha! Abra o portão da jaula dos ratos e derrote um Giant Rat no corpo a corpo.',
    es: '¡Estás listo para la batalla! Abre la puerta de la jaula de ratas y derrota a un Giant Rat cuerpo a cuerpo.',
  },
  'You forged a Bronze Dagger! Pass through the eastern cavern gate to meet the Combat Instructor.': {
    'pt-BR': 'Você forjou uma Bronze Dagger! Passe pelo portão leste da caverna para conhecer o Combat Instructor.',
    es: '¡Forjaste una Bronze Dagger! Cruza la puerta este de la caverna para conocer al Combat Instructor.',
  },
  'You have already completed my lesson. Head east through the door to continue your training!': {
    'pt-BR': 'Você já concluiu minha lição. Siga para o leste pela porta para continuar seu treinamento!',
    es: 'Ya has completado mi lección. ¡Dirígete al este por la puerta para continuar tu entrenamiento!',
  },
  'You have graduated from combat training — climb the exit ladder to move on!': {
    'pt-BR': 'Você se formou no treinamento de combate — suba pela escada de saída para seguir em frente!',
    es: 'Te has graduado del entrenamiento de combate — ¡sube por la escalera de salida para continuar!',
  },
  'You have mastered basic survival! Pass through the wooden gate to the west and visit the Master Chef.': {
    'pt-BR': 'Você dominou a sobrevivência básica! Passe pelo portão de madeira a oeste e visite o Master Chef.',
    es: '¡Has dominado la supervivencia básica! Cruza la puerta de madera al oeste y visita al Master Chef.',
  },
  'You mined Tin and Copper! Smelt them into a Bronze Bar at the Furnace.': {
    'pt-BR': 'Você minerou Tin e Copper! Funda-os em uma Bronze Bar na fornalha.',
    es: '¡Minaste Tin y Copper! Fúndelos en una Bronze Bar en el horno.',
  },
  'You must finish your current Tutorial Island lesson first.': {
    'pt-BR': 'Você precisa terminar sua lição atual em Tutorial Island primeiro.',
    es: 'Primero debes terminar tu lección actual en Tutorial Island.',
  },
  'You must finish your current lesson before using this ladder.': {
    'pt-BR': 'Você precisa terminar sua lição atual antes de usar esta escada.',
    es: 'Debes terminar tu lección actual antes de usar esta escalera.',
  },
  'You must slay a Giant Rat using Ranged (Shortbow & Bronze Arrows) before climbing up!': {
    'pt-BR': 'Você precisa derrotar um Giant Rat à Distância (Shortbow e Bronze Arrows) antes de subir!',
    es: '¡Debes derrotar a un Giant Rat a Distancia (Shortbow y Bronze Arrows) antes de subir!',
  },
  'You must slay a Giant Rat with your Shortbow & Bronze Arrows before climbing up!': {
    'pt-BR': 'Você precisa derrotar um Giant Rat com seu Shortbow e Bronze Arrows antes de subir!',
    es: '¡Debes derrotar a un Giant Rat con tu Shortbow y Bronze Arrows antes de subir!',
  },
  'You prospected both Tin and Copper! Speak to the Mining Instructor for a Bronze Pickaxe.': {
    'pt-BR': 'Você analisou Tin e Copper! Fale com o Mining Instructor para receber um Bronze Pickaxe.',
    es: '¡Prospeccionaste Tin y Copper! Habla con el Mining Instructor para recibir un Bronze Pickaxe.',
  },
  'You will receive the standard starter kit and be teleported straight to Lumbridge Courtyard.': {
    'pt-BR': 'Você receberá o kit inicial padrão e será teleportado diretamente para Lumbridge Courtyard.',
    es: 'Recibirás el equipo inicial estándar y serás teletransportado directamente a Lumbridge Courtyard.',
  },
  'Your Quest Journal tracks every adventure across Gielinor: Red means not started, Yellow means in progress, and Green means complete!': {
    'pt-BR': 'Seu Diário de Missões acompanha cada aventura por Gielinor: Vermelho significa não iniciada, Amarelo em andamento e Verde concluída!',
    es: 'Tu Diario de Misiones registra cada aventura en Gielinor: Rojo significa no iniciada, Amarillo en progreso y ¡Verde completada!',
  },
  'Your final instructor awaits to the south-east — exit through the west chapel door and follow the coastal path to meet the Magic Instructor!': {
    'pt-BR': 'Seu último instrutor o aguarda ao sudeste — saia pela porta oeste da capela e siga o caminho costeiro para encontrar o Magic Instructor!',
    es: 'Tu último instructor te espera al sureste — ¡sal por la puerta oeste de la capilla y sigue el sendero costero para conocer al Magic Instructor!',
  },

  // ==========================================================================
  // CORE TOWN NPCs, TUTORS, SALONS, CHARTERS & STRONGHOLD (`npcAI.ts`)
  // ==========================================================================
  'Your Anti-dragon shield and antifire potion completely protect you from the dragon fire!': {
    'pt-BR': 'Seu Anti-dragon shield e sua poção antifogo protegem você completamente do fogo do dragão!',
    es: '¡Tu Anti-dragon shield y tu poción antifuego te protegen por completo del fuego del dragón!',
  },
  'Your Anti-dragon shield absorbs most of the dragon fire!': {
    'pt-BR': 'Seu Anti-dragon shield absorve a maior parte do fogo do dragão!',
    es: '¡Tu Anti-dragon shield absorbe la mayor parte del fuego del dragón!',
  },
  'Your antifire potion shields you from some of the dragon fire!': {
    'pt-BR': 'Sua poção antifogo protege você de parte do fogo do dragão!',
    es: '¡Tu poción antifuego te protege de parte del fuego del dragón!',
  },
  'You are horribly burnt by the dragon fire! (Equip an Anti-dragon shield!)': {
    'pt-BR': 'Você foi horrivelmente queimado pelo fogo do dragão! (Equipe um Anti-dragon shield!)',
    es: '¡El fuego del dragón te ha quemado gravemente! (¡Equipa un Anti-dragon shield!)',
  },
  'Complete the Rune Mysteries quest to unlock the Rune Essence Mine teleport!': {
    'pt-BR': 'Conclua a missão Rune Mysteries para desbloquear o teleporte para a Rune Essence Mine!',
    es: '¡Completa la misión Rune Mysteries para desbloquear el teletransporte a la Rune Essence Mine!',
  },
  'The portal returns you to the surface.': {
    'pt-BR': 'O portal leva você de volta à superfície.',
    es: 'El portal te devuelve a la superficie.',
  },
  'You can only claim free training supplies once every 30 minutes.': {
    'pt-BR': 'Você só pode resgatar suprimentos gratuitos de treino uma vez a cada 30 minutos.',
    es: 'Solo puedes reclamar suministros de entrenamiento gratuitos una vez cada 30 minutos.',
  },
  'You already have a training sword!': {
    'pt-BR': 'Você já possui uma Training Sword!',
    es: '¡Ya tienes una Training Sword!',
  },
  'Harlan hands you a Training Sword and Shield.': {
    'pt-BR': 'Harlan lhe entrega uma Training Sword e um Training Shield.',
    es: 'Harlan te entrega una Training Sword y un Training Shield.',
  },
  'You already have a training bow!': {
    'pt-BR': 'Você já possui um Training Bow!',
    es: '¡Ya tienes un Training Bow!',
  },
  'Nemarti hands you a Training Bow and 25 arrows.': {
    'pt-BR': 'Nemarti lhe entrega um Training Bow e 25 flechas.',
    es: 'Nemarti te entrega un Training Bow y 25 flechas.',
  },
  'You already carry runes — use those first!': {
    'pt-BR': 'Você já está carregando runas — use essas primeiro!',
    es: 'Ya llevas runas encima — ¡usa esas primero!',
  },
  'Mikasi hands you 30 Air Runes and 30 Mind Runes.': {
    'pt-BR': 'Mikasi lhe entrega 30 Air Runes e 30 Mind Runes.',
    es: 'Mikasi te entrega 30 Air Runes y 30 Mind Runes.',
  },
  'Claim free Training Sword & Shield': {
    'pt-BR': 'Resgatar Training Sword e Shield grátis',
    es: 'Reclamar Training Sword y Shield gratis',
  },
  'Claim free Training Bow & 25 Arrows': {
    'pt-BR': 'Resgatar Training Bow e 25 flechas grátis',
    es: 'Reclamar Training Bow y 25 flechas gratis',
  },
  'Claim free 30 Air & 30 Mind Runes': {
    'pt-BR': 'Resgatar 30 Air Runes e 30 Mind Runes grátis',
    es: 'Reclamar 30 Air Runes y 30 Mind Runes gratis',
  },
  'I can hand out free starter training gear if your hands are empty.': {
    'pt-BR': 'Posso entregar equipamento gratuito de treino inicial se você estiver de mãos vazias.',
    es: 'Puedo entregarte equipo gratuito de entrenamiento inicial si tienes las manos vacías.',
  },
  'What should you do if another player asks for your password?': {
    'pt-BR': 'O que você deve fazer se outro jogador pedir sua senha?',
    es: '¿Qué debes hacer si otro jugador te pide tu contraseña?',
  },
  'Tell them right away': {
    'pt-BR': 'Contar na mesma hora',
    es: 'Decírsela de inmediato',
  },
  'Never give out your password and report them': {
    'pt-BR': 'Nunca revelar sua senha e denunciar o jogador',
    es: 'Nunca dar tu contraseña y reportarlo',
  },
  'Share it only if they say they are a moderator': {
    'pt-BR': 'Compartilhar apenas se disserem que são moderadores',
    es: 'Compartirla solo si dicen ser moderadores',
  },
  'Someone offers to double your coins or trim your armour for free. What should you do?': {
    'pt-BR': 'Alguém oferece dobrar suas moedas ou enfeitar sua armadura de graça. O que você deve fazer?',
    es: 'Alguien ofrece duplicar tus monedas o adornar tu armadura gratis. ¿Qué debes hacer?',
  },
  'Decline — it is a classic scam!': {
    'pt-BR': 'Recusar — é um golpe clássico!',
    es: 'Rechazar — ¡es una estafa clásica!',
  },
  'Hand over your Rune Platebody immediately': {
    'pt-BR': 'Entregar sua Rune Platebody imediatamente',
    es: 'Entregar tu Rune Platebody inmediatamente',
  },
  'Drop your items to prove trust': {
    'pt-BR': 'Soltar seus itens no chão para provar confiança',
    es: 'Soltar tus objetos para demostrar confianza',
  },
  'How should you keep your account safe on a shared computer?': {
    'pt-BR': 'Como você deve manter sua conta segura em um computador compartilhado?',
    es: '¿Cómo debes mantener segura tu cuenta en una computadora compartida?',
  },
  'Leave yourself logged in': {
    'pt-BR': 'Deixar a conta conectada',
    es: 'Dejar la sesión abierta',
  },
  'Always log out completely when you step away': {
    'pt-BR': 'Sempre sair completamente da conta ao se afastar',
    es: 'Cerrar siempre sesión por completo al alejarte',
  },
  'Save your password in public chat': {
    'pt-BR': 'Salvar sua senha no chat público',
    es: 'Guardar tu contraseña en el chat público',
  },
  'Will an Open OldRune Moderator ever ask for your password?': {
    'pt-BR': 'Um Moderador do Open OldRune alguma vez pedirá sua senha?',
    es: '¿Un Moderador de Open OldRune te pedirá alguna vez tu contraseña?',
  },
  'Yes, for account checks': {
    'pt-BR': 'Sim, para verificações de conta',
    es: 'Sí, para revisiones de cuenta',
  },
  'Only on weekends': {
    'pt-BR': 'Apenas nos fins de semana',
    es: 'Solo los fines de semana',
  },
  'No, NEVER!': {
    'pt-BR': 'Não, NUNCA!',
    es: '¡No, NUNCA!',
  },
  'You need to approach a Stronghold gate first.': {
    'pt-BR': 'Você precisa se aproximar de um portão da Stronghold primeiro.',
    es: 'Primero debes acercarte a una puerta de la Stronghold.',
  },
  'Correct! The Stronghold gate swings open for you.': {
    'pt-BR': 'Correto! O portão da Stronghold se abre para você.',
    es: '¡Correcto! La puerta de la Stronghold se abre para ti.',
  },
  'Incorrect! The guardian of the Stronghold refuses you passage.': {
    'pt-BR': 'Incorreto! O guardião da Stronghold recusa sua passagem.',
    es: '¡Incorrecto! El guardián de la Stronghold te niega el paso.',
  },
  'Your fresh new look is complete!': {
    'pt-BR': 'Seu novo visual estiloso está pronto!',
    es: '¡Tu nuevo aspecto está listo!',
  },
  'Talk to Captain Ned after recovering the Crandor Map and repairing the Lady Lumbridge!': {
    'pt-BR': 'Fale com Captain Ned depois de recuperar o Crandor Map e consertar o Lady Lumbridge!',
    es: '¡Habla con Captain Ned después de recuperar el Crandor Map y reparar el Lady Lumbridge!',
  },
  'Captain Ned steers the Lady Lumbridge across the treacherous reef to Crandor Island!': {
    'pt-BR': 'Captain Ned conduz o Lady Lumbridge pelo recife traiçoeiro até Crandor Island!',
    es: '¡Captain Ned guía el Lady Lumbridge a través del arrecife traicionero hasta Crandor Island!',
  },
  'Captain Tock sails you back to Port Sarim!': {
    'pt-BR': 'Captain Tock leva você de barco de volta a Port Sarim!',
    es: '¡Captain Tock te lleva navegando de regreso a Port Sarim!',
  },
  'Captain Tock sails you across the southern sea to Corsair Cove!': {
    'pt-BR': 'Captain Tock leva você pelo mar do sul até Corsair Cove!',
    es: '¡Captain Tock te lleva por el mar del sur hasta Corsair Cove!',
  },
  'You need 30 coins to pay Seaman Lorris for the voyage to Karamja.': {
    'pt-BR': 'Você precisa de 30 moedas para pagar Seaman Lorris pela viagem até Karamja.',
    es: 'Necesitas 30 monedas para pagarle a Seaman Lorris el viaje a Karamja.',
  },
  'You pay 30 coins, board the ship, and sail across the sea to Karamja!': {
    'pt-BR': 'Você paga 30 moedas, embarca no navio e navega pelo mar até Karamja!',
    es: '¡Pagas 30 monedas, abordas el barco y navegas por el mar hasta Karamja!',
  },
  'You pay 30 coins, board the ship, and sail across the sea back to Port Sarim!': {
    'pt-BR': 'Você paga 30 moedas, embarca no navio e navega pelo mar de volta a Port Sarim!',
    es: '¡Pagas 30 monedas, abordas el barco y navegas por el mar de regreso a Port Sarim!',
  },
  'You board the return ship and sail across the sea back to Port Sarim!': {
    'pt-BR': 'Você embarca no navio de volta e navega pelo mar até Port Sarim!',
    es: '¡Abordas el barco de regreso y navegas por el mar hasta Port Sarim!',
  },
  'Hello there! Fine weather in Gielinor today.': {
    'pt-BR': 'Olá! Belo tempo em Gielinor hoje.',
    es: '¡Hola! Hace muy buen tiempo en Gielinor hoy.',
  },
  'I heard the Grand Exchange in Varrock is bustling with traders.': {
    'pt-BR': 'Ouvi dizer que o Grand Exchange em Varrock está lotado de comerciantes.',
    es: 'Escuché que el Grand Exchange en Varrock está repleto de comerciantes.',
  },
  'Watch out for the Dark Wizards south of Varrock!': {
    'pt-BR': 'Cuidado com os Dark Wizards ao sul de Varrock!',
    es: '¡Ten cuidado con los Dark Wizards al sur de Varrock!',
  },
  'Have you visited Lumbridge Castle rooftop bank? Quite a view!': {
    'pt-BR': 'Você já visitou o banco no topo de Lumbridge Castle? Que vista incrível!',
    es: '¿Has visitado el banco en la azotea de Lumbridge Castle? ¡Menuda vista!',
  },
  'Seaman Lorris at Port Sarim sails to Karamja Island for just 30 coins.': {
    'pt-BR': 'Seaman Lorris em Port Sarim navega até Karamja Island por apenas 30 moedas.',
    es: 'Seaman Lorris en Port Sarim navega hasta Karamja Island por solo 30 monedas.',
  },
  'Beware crossing the Wilderness ditch north of Edgeville and Varrock!': {
    'pt-BR': 'Tenha cuidado ao atravessar a vala da Wilderness ao norte de Edgeville e Varrock!',
    es: '¡Ten cuidado al cruzar la zanja de la Wilderness al norte de Edgeville y Varrock!',
  },
  'Good day, how may I help you?': {
    'pt-BR': 'Bom dia, como posso ajudar?',
    es: 'Buen día, ¿en qué puedo ayudarte?',
  },
  "I'd like to access my bank account, please.": {
    'pt-BR': 'Gostaria de acessar minha conta bancária, por favor.',
    es: 'Quisiera acceder a mi cuenta bancaria, por favor.',
  },
  'Never mind.': {
    'pt-BR': 'Deixa para lá.',
    es: 'No importa.',
  },
  'Welcome to the Grand Exchange!': {
    'pt-BR': 'Bem-vindo ao Grand Exchange!',
    es: '¡Bienvenido al Grand Exchange!',
  },
  'Would you like to buy or sell items on the open market?': {
    'pt-BR': 'Gostaria de comprar ou vender itens no mercado aberto?',
    es: '¿Te gustaría comprar o vender objetos en el mercado abierto?',
  },
  "I'd like to set up trade offers please.": {
    'pt-BR': 'Gostaria de criar ofertas de troca, por favor.',
    es: 'Quisiera configurar ofertas de intercambio, por favor.',
  },
  'Tell me about the Grand Exchange.': {
    'pt-BR': 'Conte-me sobre o Grand Exchange.',
    es: 'Cuéntame sobre el Grand Exchange.',
  },
  'No thank you.': {
    'pt-BR': 'Não, obrigado.',
    es: 'No, gracias.',
  },
  'You have 6 offer slots to place Buy and Sell limit orders.': {
    'pt-BR': 'Você tem 6 espaços de oferta para criar ordens de Compra e Venda.',
    es: 'Tienes 6 espacios de oferta para colocar órdenes de Compra y Venta.',
  },
  'Matching player orders execute automatically with price-time priority!': {
    'pt-BR': 'Ordens compatíveis de jogadores são executadas automaticamente por prioridade de preço e tempo!',
    es: '¡Las órdenes compatibles entre jugadores se ejecutan automáticamente por prioridad de precio y tiempo!',
  },
  'Greetings friend! I am a manufacturer of leather.': {
    'pt-BR': 'Saudações, amigo! Eu trabalho com fabricação de couro.',
    es: '¡Saludos, amigo! Me dedico a curtir cuero.',
  },
  'I can tan cowhides into Soft Leather (1 gp) or Hard Leather (3 gp).': {
    'pt-BR': 'Posso curtir couros em Soft Leather (1 gp) ou Hard Leather (3 gp).',
    es: 'Puedo curtir pieles de vaca en Soft Leather (1 gp) o Hard Leather (3 gp).',
  },
  'Yes please, tan my hides.': {
    'pt-BR': 'Sim, por favor, curta meus couros.',
    es: 'Sí por favor, curte mis pieles.',
  },
  'No thanks.': {
    'pt-BR': 'Não, obrigado.',
    es: 'No, gracias.',
  },
  'You may pass for free, friend of Prince Ali!': {
    'pt-BR': 'Você pode passar de graça, amigo de Prince Ali!',
    es: '¡Puedes pasar gratis, amigo de Prince Ali!',
  },
  'Halt! You must pay a toll of 10 gold coins to pass through the Al Kharid gate.': {
    'pt-BR': 'Alto lá! Você deve pagar um pedágio de 10 moedas de ouro para passar pelo portão de Al Kharid.',
    es: '¡Alto! Debes pagar un peaje de 10 monedas de oro para cruzar la puerta de Al Kharid.',
  },
  'Yes, OK. (Pay 10 coins)': {
    'pt-BR': 'Sim, tudo bem. (Pagar 10 moedas)',
    es: 'Sí, de acuerdo. (Pagar 10 monedas)',
  },
  'No thank you, I will walk around.': {
    'pt-BR': 'Não, obrigado, vou dar a volta.',
    es: 'No gracias, daré la vuelta.',
  },
  'Oh dear, you do not have 10 coins.': {
    'pt-BR': 'Oh não, você não tem 10 moedas.',
    es: 'Vaya, no tienes 10 monedas.',
  },
  'You pay the guard 10 coins and pass through the gate.': {
    'pt-BR': 'Você paga 10 moedas ao guarda e atravessa o portão.',
    es: 'Le pagas 10 monedas al guardia y cruzas la puerta.',
  },
  'Not today.': {
    'pt-BR': 'Hoje não.',
    es: 'Hoy no.',
  },
  'Do you want to go on a trip to Karamja Island?': {
    'pt-BR': 'Você quer fazer uma viagem até Karamja Island?',
    es: '¿Quieres hacer un viaje a Karamja Island?',
  },
  'The trip will cost you 30 coins — great lobster fishing and volcano adventures await!': {
    'pt-BR': 'A viagem custa 30 moedas — ótima pesca de lagostas e aventuras no vulcão aguardam!',
    es: 'El viaje te costará 30 monedas — ¡te esperan gran pesca de langostas y aventuras en el volcán!',
  },
  'Yes please. (Pay 30 coins)': {
    'pt-BR': 'Sim, por favor. (Pagar 30 moedas)',
    es: 'Sí, por favor. (Pagar 30 monedas)',
  },
  'No, thank you.': {
    'pt-BR': 'Não, obrigado.',
    es: 'No, gracias.',
  },
  'Can I help you? Ready to sail back to Port Sarim on the mainland?': {
    'pt-BR': 'Posso ajudar? Pronto para navegar de volta a Port Sarim, no continente?',
    es: '¿Puedo ayudarte? ¿Listo para navegar de regreso a Port Sarim en el continente?',
  },
  'Standard passage is 30 coins (or free if your pockets are empty).': {
    'pt-BR': 'A passagem padrão custa 30 moedas (ou grátis se seus bolsos estiverem vazios).',
    es: 'El pasaje estándar cuesta 30 monedas (o gratis si tienes los bolsillos vacíos).',
  },
  'Yes please, take me back to Port Sarim.': {
    'pt-BR': 'Sim, por favor, leve-me de volta a Port Sarim.',
    es: 'Sí por favor, llévame de regreso a Port Sarim.',
  },
  'Not yet, I want to explore Karamja.': {
    'pt-BR': 'Ainda não, quero explorar Karamja.',
    es: 'Todavía no, quiero explorar Karamja.',
  },
  'Greetings, citizen! The White Knights guard Falador and the Dwarven Mine.': {
    'pt-BR': 'Saudações, cidadão! Os White Knights protegem Falador e a Dwarven Mine.',
    es: '¡Saludos, ciudadano! Los White Knights protegen Falador y la Dwarven Mine.',
  },
  'Keep the peace within these gleaming white walls.': {
    'pt-BR': 'Mantenha a paz dentro destas muralhas brancas reluzentes.',
    es: 'Mantén la paz dentro de estas relucientes murallas blancas.',
  },
  'Saradomin bless you, adventurer! The Zamorakians locked me in this upper abbey cell above Paterdomus Temple.': {
    'pt-BR': 'Que Saradomin o abençoe, aventureiro! Os seguidores de Zamorak me trancaram nesta cela superior acima de Paterdomus Temple.',
    es: '¡Que Saradomin te bendiga, aventurero! Los seguidores de Zamorak me encerraron en esta celda superior sobre Paterdomus Temple.',
  },
  'Keep the River Salve barrier blessed — beyond the eastern bridge lie the haunted Barrows Crypts and the Morytania Slayer Tower!': {
    'pt-BR': 'Mantenha abençoada a barreira do River Salve — além da ponte leste ficam as assombradas Barrows Crypts e a Morytania Slayer Tower!',
    es: 'Mantén bendecida la barrera del River Salve — ¡más allá del puente este se encuentran las embrujadas Barrows Crypts y la Morytania Slayer Tower!',
  },
  'Peace be with you, traveller. Feel free to pray at our monastery altar.': {
    'pt-BR': 'A paz esteja com você, viajante. Sinta-se à vontade para rezar no altar do nosso monastério.',
    es: 'La paz sea contigo, viajero. Siéntete libre de rezar en el altar de nuestro monasterio.',
  },
  'Take care if you venture north across the Wilderness ditch!': {
    'pt-BR': 'Tenha cuidado se se aventurar ao norte atravessando a vala da Wilderness!',
    es: '¡Ten cuidado si te aventuras hacia el norte cruzando la zanja de la Wilderness!',
  },
  'Can I help you at all?': {
    'pt-BR': 'Posso ajudar em alguma coisa?',
    es: '¿Puedo ayudarte en algo?',
  },
  'Yes please. What are you selling?': {
    'pt-BR': 'Sim, por favor. O que você está vendendo?',
    es: 'Sí, por favor. ¿Qué vendes?',
  },
  'Remarkable! You have completed every single classic F2P quest in Gielinor!': {
    'pt-BR': 'Extraordinário! Você concluiu todas as missões clássicas F2P de Gielinor!',
    es: '¡Extraordinario! ¡Has completado todas y cada una de las misiones clásicas F2P de Gielinor!',
  },
  "Seek adventure across Lumbridge, Varrock, Draynor, Falador, Wizards' Tower, and Ice Mountain — 12 legendary quests await!": {
    'pt-BR': "Busque aventuras por Lumbridge, Varrock, Draynor, Falador, Wizards' Tower e Ice Mountain — missões lendárias aguardam!",
    es: "Busca aventuras por Lumbridge, Varrock, Draynor, Falador, Wizards' Tower e Ice Mountain — ¡misiones legendarias te esperan!",
  },

  // ==========================================================================
  // BANKING (`banking.ts`), TRADING (`trading.ts`), GE (`grandExchange.ts`), SHOPS (`shops.ts`)
  // ==========================================================================
  'Finish your trade before opening the bank.': {
    'pt-BR': 'Termine sua troca antes de abrir o banco.',
    es: 'Termina tu intercambio antes de abrir el banco.',
  },
  'You need to be closer to a bank to do that.': {
    'pt-BR': 'Você precisa estar mais perto de um banco para fazer isso.',
    es: 'Necesitas estar más cerca de un banco para hacer eso.',
  },
  'You cannot use the bank while in a trade.': {
    'pt-BR': 'Você não pode usar o banco durante uma troca.',
    es: 'No puedes usar el banco durante un intercambio.',
  },
  'You are too far away from the bank.': {
    'pt-BR': 'Você está longe demais do banco.',
    es: 'Estás demasiado lejos del banco.',
  },
  'Your bank is full.': {
    'pt-BR': 'Seu banco está cheio.',
    es: 'Tu banco está lleno.',
  },
  'This item cannot be withdrawn as a note.': {
    'pt-BR': 'Este item não pode ser retirado como nota bancária.',
    es: 'Este objeto no se puede retirar como nota bancaria.',
  },
  'Not enough inventory space.': {
    'pt-BR': 'Espaço insuficiente na mochila.',
    es: 'No hay suficiente espacio en la mochila.',
  },
  'You have nothing to deposit.': {
    'pt-BR': 'Você não tem nada para depositar.',
    es: 'No tienes nada que depositar.',
  },
  'You are not wearing anything to deposit.': {
    'pt-BR': 'Você não está vestindo nada para depositar.',
    es: 'No llevas nada equipado para depositar.',
  },
  'Bank placeholders enabled.': {
    'pt-BR': 'Marcadores de espaço do banco ativados.',
    es: 'Marcadores de posición del banco activados.',
  },
  'Bank placeholders disabled.': {
    'pt-BR': 'Marcadores de espaço do banco desativados.',
    es: 'Marcadores de posición del banco desactivados.',
  },
  'Other player is no longer available.': {
    'pt-BR': 'O outro jogador não está mais disponível.',
    es: 'El otro jugador ya no está disponible.',
  },
  'Trade cancelled.': {
    'pt-BR': 'Troca cancelada.',
    es: 'Intercambio cancelado.',
  },
  'Trade cancelled due to combat.': {
    'pt-BR': 'Troca cancelada devido ao combate.',
    es: 'Intercambio cancelado debido al combate.',
  },
  'Trade cancelled — moved too far away.': {
    'pt-BR': 'Troca cancelada — afastou-se demais.',
    es: 'Intercambio cancelado — te alejaste demasiado.',
  },
  'Trade failed: insufficient inventory space or missing items.': {
    'pt-BR': 'A troca falhou: espaço insuficiente na mochila ou itens ausentes.',
    es: 'El intercambio falló: espacio insuficiente en la mochila o faltan objetos.',
  },
  'Trade failed: inventory state changed.': {
    'pt-BR': 'A troca falhou: o estado da mochila mudou.',
    es: 'El intercambio falló: el estado de la mochila cambió.',
  },
  'Accepted trade.': {
    'pt-BR': 'Troca aceita.',
    es: 'Intercambio aceptado.',
  },
  'You must complete Tutorial Island before trading.': {
    'pt-BR': 'Você precisa concluir Tutorial Island antes de trocar.',
    es: 'Debes completar Tutorial Island antes de intercambiar.',
  },
  'You are already in a trade.': {
    'pt-BR': 'Você já está em uma troca.',
    es: 'Ya estás en un intercambio.',
  },
  "You can't trade with yourself.": {
    'pt-BR': 'Você não pode trocar consigo mesmo.',
    es: 'No puedes intercambiar contigo mismo.',
  },
  'That player is no longer available.': {
    'pt-BR': 'Esse jogador não está mais disponível.',
    es: 'Ese jugador ya no está disponible.',
  },
  'Other player is busy at the moment.': {
    'pt-BR': 'O outro jogador está ocupado no momento.',
    es: 'El otro jugador está ocupado en este momento.',
  },
  'You are too far away to trade with that player.': {
    'pt-BR': 'Você está longe demais para trocar com esse jogador.',
    es: 'Estás demasiado lejos para intercambiar con ese jugador.',
  },
  'Sending trade offer...': {
    'pt-BR': 'Enviando pedido de troca...',
    es: 'Enviando oferta de intercambio...',
  },
  'Declined trade.': {
    'pt-BR': 'Troca recusada.',
    es: 'Intercambio rechazado.',
  },
  'Other player declined trade.': {
    'pt-BR': 'O outro jogador recusou a troca.',
    es: 'El otro jugador rechazó el intercambio.',
  },
  'That trade request has expired.': {
    'pt-BR': 'Esse pedido de troca expirou.',
    es: 'Esa solicitud de intercambio ha expirado.',
  },
  "You can't trade this item.": {
    'pt-BR': 'Você não pode trocar este item.',
    es: 'No puedes intercambiar este objeto.',
  },
  'Trade was recently modified! Wait a moment before accepting.': {
    'pt-BR': 'A troca foi modificada recentemente! Aguarde um instante antes de aceitar.',
    es: '¡El intercambio fue modificado recientemente! Espera un momento antes de aceptar.',
  },
  "You don't have enough inventory space for this trade.": {
    'pt-BR': 'Você não tem espaço suficiente na mochila para esta troca.',
    es: 'No tienes suficiente espacio en la mochila para este intercambio.',
  },
  "Other player doesn't have enough inventory space for this trade.": {
    'pt-BR': 'O outro jogador não tem espaço suficiente na mochila para esta troca.',
    es: 'El otro jugador no tiene suficiente espacio en la mochila para este intercambio.',
  },
  'Other player disconnected.': {
    'pt-BR': 'O outro jogador desconectou.',
    es: 'El otro jugador se desconectó.',
  },
  'Other player disconnected. Trade cancelled.': {
    'pt-BR': 'O outro jogador desconectou. Troca cancelada.',
    es: 'El otro jugador se desconectó. Intercambio cancelado.',
  },
  'Finish your trade before using the Grand Exchange.': {
    'pt-BR': 'Termine sua troca antes de usar o Grand Exchange.',
    es: 'Termina tu intercambio antes de usar el Grand Exchange.',
  },
  'You must complete Tutorial Island to use the Grand Exchange.': {
    'pt-BR': 'Você precisa concluir Tutorial Island para usar o Grand Exchange.',
    es: 'Debes completar Tutorial Island para usar el Grand Exchange.',
  },
  'You must be near the Grand Exchange to do that.': {
    'pt-BR': 'Você precisa estar perto do Grand Exchange para fazer isso.',
    es: 'Debes estar cerca del Grand Exchange para hacer eso.',
  },
  'You cannot use the Grand Exchange while in a trade.': {
    'pt-BR': 'Você não pode usar o Grand Exchange durante uma troca.',
    es: 'No puedes usar el Grand Exchange durante un intercambio.',
  },
  'That item cannot be traded on the Grand Exchange.': {
    'pt-BR': 'Esse item não pode ser negociado no Grand Exchange.',
    es: 'Ese objeto no se puede comerciar en el Grand Exchange.',
  },
  'Invalid quantity or price.': {
    'pt-BR': 'Quantidade ou preço inválido.',
    es: 'Cantidad o precio inválido.',
  },
  'Total offer value exceeds maximum limit.': {
    'pt-BR': 'O valor total da oferta excede o limite máximo.',
    es: 'El valor total de la oferta excede el límite máximo.',
  },
  'That Grand Exchange slot is already occupied.': {
    'pt-BR': 'Esse espaço do Grand Exchange já está ocupado.',
    es: 'Ese espacio del Grand Exchange ya está ocupado.',
  },
  "You don't have enough coins for that offer.": {
    'pt-BR': 'Você não tem moedas suficientes para essa oferta.',
    es: 'No tienes suficientes monedas para esa oferta.',
  },
  "You don't have enough of that item to sell.": {
    'pt-BR': 'Você não tem quantidade suficiente desse item para vender.',
    es: 'No tienes suficiente cantidad de ese objeto para vender.',
  },
  'Grand Exchange offer aborted.': {
    'pt-BR': 'Oferta do Grand Exchange cancelada.',
    es: 'Oferta del Grand Exchange cancelada.',
  },
  'Finish your trade before shopping.': {
    'pt-BR': 'Termine sua troca antes de fazer compras.',
    es: 'Termina tu intercambio antes de comprar.',
  },
  'You need to be closer to the shopkeeper.': {
    'pt-BR': 'Você precisa estar mais perto do comerciante.',
    es: 'Necesitas estar más cerca del comerciante.',
  },
  'You must complete the Dragon Slayer quest before Oziach will sell you Rune Platebodies and Green Dragonhide!': {
    'pt-BR': 'Você precisa concluir a missão Dragon Slayer antes que Oziach lhe venda Rune Platebodies e Green Dragonhide!',
    es: '¡Debes completar la misión Dragon Slayer antes de que Oziach te venda Rune Platebodies y Green Dragonhide!',
  },
  'You cannot use a shop while in a trade.': {
    'pt-BR': 'Você não pode usar uma loja durante uma troca.',
    es: 'No puedes usar una tienda durante un intercambio.',
  },
  'You are too far away from the shopkeeper.': {
    'pt-BR': 'Você está longe demais do comerciante.',
    es: 'Estás demasiado lejos del comerciante.',
  },
  'That item is currently out of stock.': {
    'pt-BR': 'Esse item está sem estoque no momento.',
    es: 'Ese objeto está agotado en este momento.',
  },
  "You don't have enough inventory space to buy any more.": {
    'pt-BR': 'Você não tem espaço suficiente na mochila para comprar mais.',
    es: 'No tienes suficiente espacio en la mochila para comprar más.',
  },
  "You don't have enough coins.": {
    'pt-BR': 'Você não tem moedas suficientes.',
    es: 'No tienes suficientes monedas.',
  },
  "You don't have enough coins to buy any more.": {
    'pt-BR': 'Você não tem moedas suficientes para comprar mais.',
    es: 'No tienes suficientes monedas para comprar más.',
  },
  "You can't sell this item to a shop.": {
    'pt-BR': 'Você não pode vender este item para uma loja.',
    es: 'No puedes vender este objeto en una tienda.',
  },
  "You can't sell this item to this shop.": {
    'pt-BR': 'Você não pode vender este item nesta loja.',
    es: 'No puedes vender este objeto en esta tienda.',
  },
  'The shop is currently full.': {
    'pt-BR': 'A loja está cheia no momento.',
    es: 'La tienda está llena en este momento.',
  },
  'You cannot hold any more coins.': {
    'pt-BR': 'Você não pode carregar mais moedas.',
    es: 'No puedes llevar más monedas.',
  },
  'The shop already has maximum stock of that item.': {
    'pt-BR': 'A loja já atingiu o estoque máximo desse item.',
    es: 'La tienda ya tiene el inventario máximo de ese objeto.',
  },
  'Not enough inventory space for the coins.': {
    'pt-BR': 'Espaço insuficiente na mochila para as moedas.',
    es: 'No hay suficiente espacio en la mochila para las monedas.',
  },

  // ==========================================================================
  // PRAYER (`prayer.ts`), CLUES (`clues.ts` + `BEGINNER_CLUE_STEPS`),
  // WILDERNESS (`wilderness.ts`) & CORE INTERACTIONS (`index.ts`)
  // ==========================================================================
  'You have run out of prayer points, you can recharge at an altar.': {
    'pt-BR': 'Seus pontos de Oração acabaram; você pode recarregá-los em um altar.',
    es: 'Te has quedado sin puntos de Oración; puedes recargarlos en un altar.',
  },
  'You have been injured and cannot use protection prayers!': {
    'pt-BR': 'Você foi ferido e não pode usar orações de proteção!',
    es: '¡Has sido herido y no puedes usar oraciones de protección!',
  },
  'You have no usable quick-prayers configured.': {
    'pt-BR': 'Você não tem orações rápidas utilizáveis configuradas.',
    es: 'No tienes oraciones rápidas utilizables configuradas.',
  },
  'Quick-prayers saved.': {
    'pt-BR': 'Orações rápidas salvas.',
    es: 'Oraciones rápidas guardadas.',
  },
  '(Travel to the location and click your Spade to dig for buried treasure!)': {
    'pt-BR': '(Viaje até o local e clique na sua Spade para cavar em busca do tesouro enterrado!)',
    es: '(¡Viaja al lugar y haz clic en tu Spade para cavar en busca del tesoro enterrado!)',
  },
  'Dig beside the golden scarecrow in the Mill Lane wheat field north-west of Lumbridge.': {
    'pt-BR': 'Cave ao lado do espantalho dourado no campo de trigo de Mill Lane, a noroeste de Lumbridge.',
    es: 'Cava junto al espantapájaros dorado en el campo de trigo de Mill Lane, al noroeste de Lumbridge.',
  },
  'Dig beneath the swaying willow trees south of Draynor Market.': {
    'pt-BR': 'Cave sob os salgueiros balançando ao sul de Draynor Market.',
    es: 'Cava bajo los sauces que se mecen al sur de Draynor Market.',
  },
  'Dig near the sparkling duck pond bridge in Falador Park.': {
    'pt-BR': 'Cave perto da ponte do lago cintilante dos patos em Falador Park.',
    es: 'Cava cerca del puente del estanque reluciente de patos en Falador Park.',
  },
  'Dig beside the bronze hero fountain in the heart of Varrock Square.': {
    'pt-BR': 'Cave ao lado da fonte de bronze do herói no coração de Varrock Square.',
    es: 'Cava junto a la fuente de bronce del héroe en el corazón de Varrock Square.',
  },
  'Dig amidst the copper and iron rocks of Rimmington Mine.': {
    'pt-BR': 'Cave entre as rochas de cobre e ferro de Rimmington Mine.',
    es: 'Cava entre las rocas de cobre y hierro de Rimmington Mine.',
  },
  'Dig beneath the desert palms surrounding the Al Kharid Oasis.': {
    'pt-BR': 'Cave sob as palmeiras do deserto ao redor do Al Kharid Oasis.',
    es: 'Cava bajo las palmeras del desierto que rodean el Al Kharid Oasis.',
  },
  'Dig atop the snowy summit of Ice Mountain north of Falador.': {
    'pt-BR': 'Cave no topo nevado de Ice Mountain, ao norte de Falador.',
    es: 'Cava en la cima nevada de Ice Mountain, al norte de Falador.',
  },
  'Dig amidst the lush banana plantation west of Musa Point pier on Karamja.': {
    'pt-BR': 'Cave em meio à exuberante plantação de bananas a oeste do píer de Musa Point, em Karamja.',
    es: 'Cava en medio de la exuberante plantación de plátanos al oeste del muelle de Musa Point, en Karamja.',
  },
  'Nothing interesting happens.': {
    'pt-BR': 'Nada de interessante acontece.',
    es: 'No ocurre nada interesante.',
  },
  'You dig a hole, but find nothing. Your clue points to a different floor or surface area.': {
    'pt-BR': 'Você cava um buraco, mas não encontra nada. Sua pista aponta para outro andar ou área da superfície.',
    es: 'Cavas un hoyo, pero no encuentras nada. Tu pista apunta a otro piso o zona de la superficie.',
  },
  'You have a funny feeling like you found a Beginner Clue Scroll!': {
    'pt-BR': 'Você tem uma sensação curiosa de que encontrou um Beginner Clue Scroll!',
    es: '¡Tienes una extraña sensación de haber encontrado un Beginner Clue Scroll!',
  },
  'A Giant Key drops to the ground! (Unlocks Obor the Hill Giant boss!)': {
    'pt-BR': 'Uma Giant Key cai no chão! (Desbloqueia Obor, o chefe Hill Giant!)',
    es: '¡Una Giant Key cae al suelo! (¡Desbloquea a Obor, el jefe Hill Giant!)',
  },
  'A Mossy Key drops to the ground! (Unlocks Bryophyta the Moss Giant boss!)': {
    'pt-BR': 'Uma Mossy Key cai no chão! (Desbloqueia Bryophyta, a chefe Moss Giant!)',
    es: '¡Una Mossy Key cae al suelo! (¡Desbloquea a Bryophyta, la jefa Moss Giant!)',
  },
  'That player is already in combat.': {
    'pt-BR': 'Esse jogador já está em combate.',
    es: 'Ese jugador ya está en combate.',
  },
  "I'm already under attack!": {
    'pt-BR': 'Já estou sob ataque!',
    es: '¡Ya estoy bajo ataque!',
  },
  'Someone else is fighting that.': {
    'pt-BR': 'Outra pessoa já está lutando contra isso.',
    es: 'Alguien más ya está luchando contra eso.',
  },
  'You have been skulled for attacking an unskulled player! You will lose all items on death (unless using Protect Item).': {
    'pt-BR': 'Você recebeu caveira por atacar um jogador sem caveira! Perderá todos os itens ao morrer (a menos que use Protect Item).',
    es: '¡Has recibido calavera por atacar a un jugador sin calavera! Perderás todos tus objetos al morir (a menos que uses Protect Item).',
  },
  'That player is already affected by a teleblock spell.': {
    'pt-BR': 'Esse jogador já está sob efeito de um feitiço Tele Block.',
    es: 'Ese jugador ya está afectado por un hechizo Tele Block.',
  },
  'That player is temporarily immune to Tele Block.': {
    'pt-BR': 'Esse jogador está temporariamente imune a Tele Block.',
    es: 'Ese jugador es temporalmente inmune a Tele Block.',
  },
  'A teleblock spell has been cast on you! Your Protect from Magic prayer halves its duration (2m 30s).': {
    'pt-BR': 'Um feitiço Tele Block foi lançado em você! Sua oração Protect from Magic reduz a duração pela metade (2m 30s).',
    es: '¡Te han lanzado un hechizo Tele Block! Tu oración Protect from Magic reduce su duración a la mitad (2m 30s).',
  },
  'A teleblock spell has been cast on you! You cannot teleport for 5 minutes.': {
    'pt-BR': 'Um feitiço Tele Block foi lançado em você! Você não pode se teleportar por 5 minutos.',
    es: '¡Te han lanzado un hechizo Tele Block! No puedes teletransportarte durante 5 minutos.',
  },
  'You have been frozen!': {
    'pt-BR': 'Você foi imobilizado!',
    es: '¡Has sido inmovilizado!',
  },
  'You have no free inventory space to un-note that.': {
    'pt-BR': 'Você não tem espaço livre na mochila para trocar essa nota bancária.',
    es: 'No tienes espacio libre en la mochila para cambiar esa nota bancaria.',
  },
  'You cannot do that while in a trade.': {
    'pt-BR': 'Você não pode fazer isso durante uma troca.',
    es: 'No puedes hacer eso durante un intercambio.',
  },
  'You cannot eat that.': {
    'pt-BR': 'Você não pode comer isso.',
    es: 'No puedes comer eso.',
  },
  'You cannot drink that.': {
    'pt-BR': 'Você não pode beber isso.',
    es: 'No puedes beber eso.',
  },
  'You cannot bury that.': {
    'pt-BR': 'Você não pode enterrar isso.',
    es: 'No puedes enterrar eso.',
  },
  'A crackling campfire. Warm enough to cook food.': {
    'pt-BR': 'Uma fogueira crepitante. Quente o suficiente para cozinhar alimentos.',
    es: 'Una fogata crepitante. Lo bastante caliente para cocinar alimentos.',
  },
  'A warm crackling campfire.': {
    'pt-BR': 'Uma fogueira quente e crepitante.',
    es: 'Una fogata cálida y crepitante.',
  },
  'You must be next to a banker or bank booth to un-note items.': {
    'pt-BR': 'Você precisa estar perto de um banqueiro ou Bank Booth para trocar notas bancárias.',
    es: 'Debes estar junto a un banquero o Bank Booth para cambiar notas bancarias.',
  },
  'You step through the mystical portal.': {
    'pt-BR': 'Você atravessa o portal místico.',
    es: 'Atraviesas el portal místico.',
  },
  'You climb over the stile.': {
    'pt-BR': 'Você pula a passagem da cerca.',
    es: 'Cruzas por encima de la valla.',
  },
  'You cannot climb over from this side.': {
    'pt-BR': 'Você não consegue passar por este lado.',
    es: 'No puedes cruzar desde este lado.',
  },
  'You board the ship and sail across the sea...': {
    'pt-BR': 'Você embarca no navio e navega pelo mar...',
    es: 'Abordas el barco y navegas por el mar...',
  },
  "The monks stop you at the gangplank: 'No weapons or armour are permitted aboard the ship to sacred Entrana!'": {
    'pt-BR': "Os monges impedem você na prancha: 'Nenhuma arma ou armadura é permitida a bordo do navio para a sagrada Entrana!'",
    es: "Los monjes te detienen en la pasarela: '¡No se permiten armas ni armaduras a bordo del barco hacia la sagrada Entrana!'",
  },
  "The monks bow peacefully: 'The pilgrim ship to Entrana is provisioning for its next voyage. May Saradomin guide your path.'": {
    'pt-BR': "Os monges se curvam pacificamente: 'O navio peregrino para Entrana está se abastecendo para a próxima viagem. Que Saradomin guie o seu caminho.'",
    es: "Los monjes hacen una reverencia pacífica: 'El barco peregrino a Entrana se está aprovisionando para su próximo viaje. Que Saradomin guíe tu camino.'",
  },
  'You leap across the Wilderness ditch. Beware — other players can attack you here!': {
    'pt-BR': 'Você salta pela vala da Wilderness. Cuidado — outros jogadores podem atacar você aqui!',
    es: '¡Saltas la zanja de la Wilderness. Cuidado — otros jugadores pueden atacarte aquí!',
  },
  'You leap south across the Wilderness ditch into safety.': {
    'pt-BR': 'Você salta para o sul pela vala da Wilderness rumo à segurança.',
    es: 'Saltas hacia el sur por la zanja de la Wilderness a un lugar seguro.',
  },
  'That fire has burned out.': {
    'pt-BR': 'Essa fogueira se apagou.',
    es: 'Esa fogata se ha apagado.',
  },
  'That talisman does not resonate with these mysterious ruins.': {
    'pt-BR': 'Esse talismã não ressoa com estas ruínas misteriosas.',
    es: 'Ese talismán no resuena con estas ruinas misteriosas.',
  },
  // Wave 18: Death (Grim Reaper) NPC Dialogues & Options (server/systems/death.ts)
  'Greetings, mortal. I am Death — keeper of lost souls and misplaced belongings.': {
    'pt-BR': 'Saudações, mortal. Eu sou Death — guardião das almas perdidas e dos pertences extraviados.',
    es: 'Saludos, mortal. Soy Death — guardián de las almas perdidas y las pertenencias extraviadas.',
  },
  'Should you ever fall in battle, your belongings rest in a 15-minute gravestone — and anything left behind comes safely to me.': {
    'pt-BR': 'Se você cair em batalha, seus pertences descansam em uma Lápide por 15 minutos — e tudo o que ficar para trás vem em segurança para mim.',
    es: 'Si alguna vez caes en batalla, tus pertenencias descansan en una Lápida durante 15 minutos — y todo lo que quede atrás viene a salvo conmigo.',
  },
  "I'd like to reclaim my lost items.": {
    'pt-BR': 'Gostaria de resgatar meus itens perdidos.',
    es: 'Me gustaría recuperar mis objetos perdidos.',
  },
  "Bring my active gravestone to Death's Office.": {
    'pt-BR': "Trazer minha Lápide ativa para Death's Office.",
    es: "Traer mi Lápida activa a Death's Office.",
  },
  'How do gravestones and death fees work?': {
    'pt-BR': 'Como funcionam as Lápides e as taxas de morte?',
    es: '¿Cómo funcionan las Lápidas y las tarifas de muerte?',
  },
  'Nothing right now, thank you.': {
    'pt-BR': 'Nada no momento, obrigado.',
    es: 'Nada por ahora, gracias.',
  },
  'On a PvM death you keep your 3 most valuable items (+1 with Protect Item) plus untradeables. The rest rest inside a 15:00 Gravestone that only counts down while you are online.': {
    'pt-BR': 'Em uma morte PvM, você mantém seus 3 itens mais valiosos (+1 com Protect Item) e itens inegociáveis. O restante fica em uma Lápide de 15:00 que só conta enquanto você está online.',
    es: 'En una muerte PvM conservas tus 3 objetos más valiosos (+1 con Protect Item) más los no intercambiables. El resto permanece en una Lápida de 15:00 que solo descuenta tiempo mientras estás conectado.',
  },
  "Items worth under 100,000 gp are always FREE to reclaim! High-value items carry a modest 1% fee (capped at 100k per item, 500k total). Anything left after 15:00 is held permanently here in Death's Office.": {
    'pt-BR': "Itens abaixo de 100.000 gp são sempre GRÁTIS para resgatar! Itens de alto valor têm uma taxa modesta de 1% (máximo 100k por item, 500k no total). O que sobrar após 15:00 fica guardado permanentemente aqui em Death's Office.",
    es: "¡Los objetos de menos de 100.000 gp son siempre GRATIS de recuperar! Los objetos de alto valor tienen una modesta tarifa del 1% (tope de 100k por objeto y 500k en total). Todo lo que quede tras 15:00 se guarda permanentemente aquí en Death's Office.",
  },
  "Open Death's Office.": {
    'pt-BR': "Abrir Death's Office.",
    es: "Abrir Death's Office.",
  },
  'Got it, thanks!': {
    'pt-BR': 'Entendi, obrigado!',
    es: '¡Entendido, gracias!',
  },
  // Wave 19: Wise Old Man Capes of Accomplishment & Hans (Explorer's ring 1)
  "Seek adventure across Lumbridge, Varrock, Draynor, Falador, Wizards' Tower, and Ice Mountain — legendary quests await!": {
    'pt-BR': "Busque aventura por Lumbridge, Varrock, Draynor, Falador, Wizards' Tower e Ice Mountain — missões lendárias aguardam!",
    es: "¡Busca aventuras por Lumbridge, Varrock, Draynor, Falador, Wizards' Tower e Ice Mountain — te aguardan misiones legendarias!",
  },
  'You are a brand new adventurer in Gielinor — you arrived today!': {
    'pt-BR': 'Você é um aventureiro recém-chegado em Gielinor — você chegou hoje!',
    es: '¡Eres un aventurero recién llegado a Gielinor — llegaste hoy!',
  },
  'Capes of Accomplishment (Level 99 Skillcapes - 99,000 gp)': {
    'pt-BR': 'Capas de Realização (Skillcapes Nível 99 - 99.000 gp)',
    es: 'Capas de Logro (Skillcapes Nivel 99 - 99.000 gp)',
  },
  'Just passing through, thank you.': {
    'pt-BR': 'Só de passagem, obrigado.',
    es: 'Solo de paso, gracias.',
  },
  "I've been walking these grounds for as long as anyone can remember. Can I help you with anything?": {
    'pt-BR': 'Tenho caminhado por estes jardins desde que me lembro. Posso ajudar em algo?',
    es: 'Llevo recorriendo estos jardines desde que cualquiera recuerda. ¿Puedo ayudarte en algo?',
  },
  "Ask about the Explorer's ring 1 (Lumbridge quests)": {
    'pt-BR': "Perguntar sobre o Explorer's ring 1 (missões de Lumbridge)",
    es: "Preguntar por el Explorer's ring 1 (misiones de Lumbridge)",
  },
  'Who lives in Lumbridge Castle?': {
    'pt-BR': 'Quem mora em Lumbridge Castle?',
    es: '¿Quién vive en Lumbridge Castle?',
  },
  'Duke Horacio rules from the first floor, our hardworking Cook tends the kitchen on the ground floor, and the Bank sits at the very top of the castle!': {
    'pt-BR': 'Duke Horacio governa no primeiro andar, nosso dedicado Cook cuida da cozinha no térreo e o Banco fica no topo do castelo!',
    es: '¡Duke Horacio gobierna en el primer piso, nuestro dedicado Cook atiende la cocina en la planta baja y el Banco está en lo más alto del castillo!',
  },
  'Capes of Accomplishment are worn only by true masters of their craft!': {
    'pt-BR': 'As Capas de Realização são usadas apenas por verdadeiros mestres em sua arte!',
    es: '¡Las Capas de Logro solo las portan los verdaderos maestros de su oficio!',
  },
  'Reach Level 99 in any of the 20 skills of Gielinor, then return with 99,000 coins to claim your Skillcape.': {
    'pt-BR': 'Alcance o Nível 99 em qualquer uma das 20 perícias de Gielinor e volte com 99.000 moedas para resgatar sua Skillcape.',
    es: 'Alcanza el Nivel 99 en cualquiera de las 20 habilidades de Gielinor y vuelve con 99.000 monedas para reclamar tu Skillcape.',
  },
  'You must hold Level 99 in that skill to purchase its Cape of Accomplishment.': {
    'pt-BR': 'Você precisa ter Nível 99 nessa perícia para comprar sua Capa de Realização.',
    es: 'Debes tener Nivel 99 en esa habilidad para comprar su Capa de Logro.',
  },
  'Your inventory is full! Clear at least one space and speak to me again.': {
    'pt-BR': 'Seu inventário está cheio! Libere pelo menos um espaço e fale comigo novamente.',
    es: '¡Tu inventario está lleno! Libera al menos un espacio y vuelve a hablar conmigo.',
  },
  "The Explorer's ring 1 is awarded to adventurers who have aided everyone across Lumbridge!": {
    'pt-BR': "O Explorer's ring 1 é concedido aos aventureiros que ajudaram todos em Lumbridge!",
    es: "¡El Explorer's ring 1 se otorga a los aventureros que han ayudado a todos en Lumbridge!",
  },
  "You already own an Explorer's ring 1! Keep it safe — and if you ever lose it, return to me and I'll happily give you a replacement for free.": {
    'pt-BR': "Você já possui um Explorer's ring 1! Guarde-o bem — e se algum dia o perder, volte falar comigo que darei outro de graça.",
    es: "¡Ya tienes un Explorer's ring 1! Guárdalo bien — y si alguna vez lo pierdes, vuelve conmigo y con gusto te daré un reemplazo gratis.",
  },
  "Your inventory is full! Clear at least one space and I'll hand over your Explorer's ring 1.": {
    'pt-BR': "Seu inventário está cheio! Libere pelo menos um espaço e eu lhe entrego seu Explorer's ring 1.",
    es: "¡Tu inventario está lleno! Libera al menos un espacio y te entregaré tu Explorer's ring 1.",
  },
  "Thank you for everything you've done for Lumbridge! Please accept this Explorer's ring 1 — if you ever lose it, come right back to me.": {
    'pt-BR': "Obrigado por tudo o que você fez por Lumbridge! Aceite este Explorer's ring 1 — se um dia perdê-lo, volte falar comigo.",
    es: "¡Gracias por todo lo que has hecho por Lumbridge! Por favor acepta este Explorer's ring 1 — si alguna vez lo pierdes, vuelve directo conmigo.",
  },
};

export const PATTERN_RULES: PatternTranslationRule[] = [
  // npcAI.ts:1087 — Rune Essence Mine teleport
  {
    pattern: /^(.+?) chants "Senventior disthine molenko!" and teleports you to the Rune Essence Mine!$/,
    'pt-BR': (_m, npc) =>
      `${npc} entoa "Senventior disthine molenko!" e teleporta você para a Rune Essence Mine!`,
    es: (_m, npc) =>
      `¡${npc} entona "Senventior disthine molenko!" y te teletransporta a la Rune Essence Mine!`,
  },
  // npcAI.ts:1286 — Makeover cost
  {
    pattern: /^You need ([\d,]+) coins for that makeover\.$/,
    'pt-BR': (_m, cost) => `Você precisa de ${cost} moedas para essa transformação.`,
    es: (_m, cost) => `Necesitas ${cost} monedas para ese cambio de aspecto.`,
  },
  // npcAI.ts:1293 — Generic coins required
  {
    pattern: /^You need ([\d,]+) coins\.$/,
    'pt-BR': (_m, cost) => `Você precisa de ${cost} moedas.`,
    es: (_m, cost) => `Necesitas ${cost} monedas.`,
  },
  // npcAI.ts:1614 — Lumbridge combat tutors
  {
    pattern: /^Greetings, adventurer! I am (.+?), Lumbridge combat tutor\.$/,
    'pt-BR': (_m, name) => `Saudações, aventureiro! Eu sou ${name}, tutor de combate de Lumbridge.`,
    es: (_m, name) => `¡Saludos, aventurero! Soy ${name}, tutor de combate de Lumbridge.`,
  },
  // npcAI.ts:1648 — Salon greeting
  {
    pattern: /^Welcome! Ready for a stylish new look\? My services cost ([\d,]+) coins\.$/,
    'pt-BR': (_m, cost) =>
      `Bem-vindo! Pronto para um novo visual estiloso? Meus serviços custam ${cost} moedas.`,
    es: (_m, cost) =>
      `¡Bienvenido! ¿Listo para un nuevo estilo? Mis servicios cuestan ${cost} monedas.`,
  },
  // npcAI.ts:1651 — Salon accept option
  {
    pattern: /^Yes please! \(([\d,]+) gp\)$/,
    'pt-BR': (_m, cost) => `Sim, por favor! (${cost} gp)`,
    es: (_m, cost) => `¡Sí, por favor! (${cost} gp)`,
  },
  // npcAI.ts:1767 — Champions' Guild shopkeeper QP requirement
  {
    pattern: /^Only champions with at least (\d+) Quest Points may browse my wares! \(You have (\d+) QP\.\)$/,
    'pt-BR': (_m, req, cur) =>
      `Apenas campeões com pelo menos ${req} Pontos de Missão podem ver minhas mercadorias! (Você tem ${cur} PM.)`,
    es: (_m, req, cur) =>
      `¡Solo campeones con al menos ${req} Puntos de Misión pueden ver mi mercancía! (Tienes ${cur} PM.)`,
  },
  // npcAI.ts:1795 — Wise Old Man QP greeting
  {
    pattern: /^Ah, welcome (.+?)! You currently hold (\d+) out of (\d+) Quest Points\.$/,
    'pt-BR': (_m, name, cur, max) =>
      `Ah, bem-vindo, ${name}! Você possui atualmente ${cur} de ${max} Pontos de Missão.`,
    es: (_m, name, cur, max) =>
      `¡Ah, bienvenido, ${name}! Actualmente tienes ${cur} de ${max} Puntos de Misión.`,
  },
  // trading.ts:523 — Incoming trade request
  {
    pattern: /^(.+?) wishes to trade with you\.$/,
    'pt-BR': (_m, name) => `${name} deseja trocar com você.`,
    es: (_m, name) => `${name} desea intercambiar contigo.`,
  },
  // grandExchange.ts:299 — Finished buying/selling
  {
    pattern: /^Grand Exchange: Finished (buying|selling) ([\d,]+) x (.+?)!$/,
    'pt-BR': (_m, side, qty, item) =>
      `Grand Exchange: Concluiu a ${side === 'buying' ? 'compra' : 'venda'} de ${qty} x ${item}!`,
    es: (_m, side, qty, item) =>
      `Grand Exchange: ¡Terminó la ${side === 'buying' ? 'compra' : 'venta'} de ${qty} x ${item}!`,
  },
  // grandExchange.ts:304 — Partial buy/sell fill
  {
    pattern: /^Grand Exchange: (Bought|Sold) ([\d,]+) x (.+?) \((\d+)\/(\d+)\)\.$/,
    'pt-BR': (_m, verb, qty, item, filled, total) =>
      `Grand Exchange: ${verb === 'Bought' ? 'Comprou' : 'Vendeu'} ${qty} x ${item} (${filled}/${total}).`,
    es: (_m, verb, qty, item, filled, total) =>
      `Grand Exchange: ${verb === 'Bought' ? 'Compraste' : 'Vendiste'} ${qty} x ${item} (${filled}/${total}).`,
  },
  // shops.ts:398 & 403 — Quest Points required for shop
  {
    pattern: /^You need at least (\d+) Quest Points to trade at (.+?)\.$/,
    'pt-BR': (_m, req, shop) =>
      `Você precisa de pelo menos ${req} Pontos de Missão para negociar em ${shop}.`,
    es: (_m, req, shop) =>
      `Necesitas al menos ${req} Puntos de Misión para comerciar en ${shop}.`,
  },
  // shops.ts:715 — Shop sell valuation
  {
    pattern: /^(.+?): shop will buy for ([\d,]+) coins\.$/,
    'pt-BR': (_m, item, price) => `${item}: a loja compra por ${price} moedas.`,
    es: (_m, item, price) => `${item}: la tienda compra por ${price} monedas.`,
  },
  // shops.ts:727 — Shop buy valuation
  {
    pattern: /^(.+?): currently costs ([\d,]+) coins\.$/,
    'pt-BR': (_m, item, price) => `${item}: custa atualmente ${price} moedas.`,
    es: (_m, item, price) => `${item}: cuesta actualmente ${price} monedas.`,
  },
  // prayer.ts:60 — Prayer level requirement
  {
    pattern: /^You need a Prayer level of (\d+) to use (.+?)\.$/,
    'pt-BR': (_m, lvl, prayer) =>
      `Você precisa de nível ${lvl} em Oração para usar ${prayer}.`,
    es: (_m, lvl, prayer) =>
      `Necesitas nivel ${lvl} de Oración para usar ${prayer}.`,
  },
  // clues.ts:154 — Clue Scroll chat banner
  {
    pattern: /^\[Clue Scroll \(Beginner\)\] (.+)$/,
    'pt-BR': (_m, hint) =>
      `[Clue Scroll (Beginner)] ${EXACT_MAP[hint]?.['pt-BR'] ?? hint}`,
    es: (_m, hint) =>
      `[Clue Scroll (Beginner)] ${EXACT_MAP[hint]?.es ?? hint}`,
  },
  // clues.ts:226 — Unearthed Reward Casket
  {
    pattern: /^You unearth a gilded Reward casket \(beginner\)! \(Beginner Treasure Trails completed: (\d+)\)$/,
    'pt-BR': (_m, count) =>
      `Você desenterra um Reward casket (beginner) dourado! (Beginner Treasure Trails concluídos: ${count})`,
    es: (_m, count) =>
      `¡Desentierras un Reward casket (beginner) dorado! (Beginner Treasure Trails completados: ${count})`,
  },
  // clues.ts:246 — Spade dig compass tug
  {
    pattern: /^You dig a hole\.\.\. Nothing here\. Your clue scroll tugs toward the (.+?)!$/,
    'pt-BR': (_m, dir) => {
      const loc = COMPASS_DIR_MAP[dir]?.['pt-BR'] ?? dir;
      return dir === 'very close by'
        ? `Você cava um buraco... Nada aqui. Seu pergaminho puxa para ${loc}!`
        : `Você cava um buraco... Nada aqui. Seu pergaminho puxa para o ${loc}!`;
    },
    es: (_m, dir) => {
      const loc = COMPASS_DIR_MAP[dir]?.es ?? dir;
      return dir === 'very close by'
        ? `Cavas un hoyo... Nada aquí. ¡Tu pergamino tira hacia ${loc}!`
        : `Cavas un hoyo... Nada aquí. ¡Tu pergamino tira hacia el ${loc}!`;
    },
  },
  // clues.ts:313 — Opened Reward Casket loot list
  {
    pattern: /^You open the Reward casket \(beginner\) and find: (.+?)!$/,
    'pt-BR': (_m, loot) => `Você abre o Reward casket (beginner) e encontra: ${loot}!`,
    es: (_m, loot) => `¡Abres el Reward casket (beginner) y encuentras: ${loot}!`,
  },
  // index.ts:201 — Bank un-noting exchange
  {
    pattern: /^(The bank|The banker|The bank booth) exchanges (\d+) bank notes? for items\.$/,
    'pt-BR': (_m, src, qty) => {
      const who = BANK_SOURCE_MAP[src]?.['pt-BR'] ?? src;
      const n = Number(qty);
      return `${who} troca ${qty} ${n === 1 ? 'nota bancária' : 'notas bancárias'} por itens.`;
    },
    es: (_m, src, qty) => {
      const who = BANK_SOURCE_MAP[src]?.es ?? src;
      const n = Number(qty);
      return `${who} cambia ${qty} ${n === 1 ? 'nota bancaria' : 'notas bancarias'} por objetos.`;
    },
  },
  // index.ts:232 — Bank note examine text
  {
    pattern: /^Swap this note at any bank for a (.+?)\.$/,
    'pt-BR': (_m, item) => `Troque esta nota em qualquer banco por ${item}.`,
    es: (_m, item) => `Cambia esta nota en cualquier banco por ${item}.`,
  },
  // index.ts:568 — Passing through portal/entrance
  {
    pattern: /^You pass through the (.+?)\.$/,
    'pt-BR': (_m, obj) => `Você atravessa ${obj}.`,
    es: (_m, obj) => `Atraviesas ${obj}.`,
  },
  // index.ts:594 & 623 — Runecrafting mysterious ruins requirement (with or without tiara)
  {
    pattern: /^You need a (.+?)(?: \(or equipped (.+?)\))? to enter these mysterious ruins\.$/,
    'pt-BR': (_m, talisman, tiara) =>
      tiara
        ? `Você precisa de um ${talisman} (ou ${tiara} equipada) para entrar nestas ruínas misteriosas.`
        : `Você precisa de um ${talisman} para entrar nestas ruínas misteriosas.`,
    es: (_m, talisman, tiara) =>
      tiara
        ? `Necesitas un ${talisman} (o ${tiara} equipada) para entrar en estas ruinas misteriosas.`
        : `Necesitas un ${talisman} para entrar en estas ruinas misteriosas.`,
  },
  // index.ts:631 — Entering Runecrafting altar temple
  {
    pattern: /^You step through the (\w+) ruins into the sacred altar temple\.$/,
    'pt-BR': (_m, elem) =>
      `Você atravessa as ruínas de ${ALTAR_ELEM_LABEL[elem.toLowerCase()] ?? elem} rumo ao templo do altar sagrado.`,
    es: (_m, elem) =>
      `Atraviesas las ruinas de ${ALTAR_ELEM_LABEL[elem.toLowerCase()] ?? elem} hacia el templo del altar sagrado.`,
  },
  // index.ts:670 & 679 — Ship charter fare
  {
    pattern: /^You need (\d+) coins to charter passage on this ship\.$/,
    'pt-BR': (_m, fare) => `Você precisa de ${fare} moedas para pagar a passagem neste navio.`,
    es: (_m, fare) => `Necesitas ${fare} monedas para pagar el pasaje en este barco.`,
  },
  // index.ts:805 — Talisman pull into mysterious ruins
  {
    pattern: /^You hold the (.+?) towards the mysterious ruins and feel a powerful force pull you through\.\.\.$/,
    'pt-BR': (_m, talisman) =>
      `Você ergue o ${talisman} em direção às ruínas misteriosas e sente uma força poderosa puxá-lo para dentro...`,
    es: (_m, talisman) =>
      `Sostienes el ${talisman} hacia las ruinas misteriosas y sientes una fuerza poderosa que te atrae hacia adentro...`,
  },
  // death.ts:1273 & 1277 — Death NPC dynamic status lines
  {
    pattern: /^I am currently safeguarding (\d+) item stack\(s\) for you in my Office\.$/,
    'pt-BR': (_m, count) =>
      `No momento, estou guardando ${count} pilha(s) de itens para você em Death's Office.`,
    es: (_m, count) =>
      `Actualmente estoy resguardando ${count} pila(s) de objetos para ti en Death's Office.`,
  },
  {
    pattern: /^Your gravestone currently stands in (.+) \((\d+), (\d+)\) with (\d+:\d+) remaining\.$/,
    'pt-BR': (_m, reg, x, z, rem) =>
      `Sua Lápide está neste momento em ${reg} (${x}, ${z}) com ${rem} restantes.`,
    es: (_m, reg, x, z, rem) =>
      `Tu Lápida se encuentra actualmente en ${reg} (${x}, ${z}) con ${rem} restantes.`,
  },
  // Wave 19: Hans & Wise Old Man dynamic dialogue lines & options (npcAI.ts)
  {
    pattern: /^Hello there, (.+)! I'm Hans, servant of Lumbridge Castle\.$/,
    'pt-BR': (_m, name) => `Olá, ${name}! Eu sou Hans, servo de Lumbridge Castle.`,
    es: (_m, name) => `¡Hola, ${name}! Soy Hans, sirviente de Lumbridge Castle.`,
  },
  {
    pattern: /^Buy (.+) \(([\d,]+) gp\)$/,
    'pt-BR': (_m, cape, gp) => `Comprar ${cape} (${gp} gp)`,
    es: (_m, cape, gp) => `Comprar ${cape} (${gp} gp)`,
  },
  {
    pattern: /^More Skillcapes \(Page (\d+)\/(\d+)\) ->$/,
    'pt-BR': (_m, page, total) => `Mais Skillcapes (Página ${page}/${total}) ->`,
    es: (_m, page, total) => `Más Skillcapes (Página ${page}/${total}) ->`,
  },
  {
    pattern: /^<- Previous Page \((\d+)\/(\d+)\)$/,
    'pt-BR': (_m, page, total) => `<- Página Anterior (${page}/${total})`,
    es: (_m, page, total) => `<- Página Anterior (${page}/${total})`,
  },
  {
    pattern: /^Splendid! You have mastered (\d+) skills? to Level 99\.$/,
    'pt-BR': (_m, count) =>
      `Esplêndido! Você dominou ${count} ${count === '1' ? 'perícia' : 'perícias'} até o Nível 99.`,
    es: (_m, count) =>
      `¡Espléndido! Has dominado ${count} ${count === '1' ? 'habilidad' : 'habilidades'} hasta el Nivel 99.`,
  },
  {
    pattern: /^Which Cape of Accomplishment would you like to buy for ([\d,]+) coins\?$/,
    'pt-BR': (_m, gp) =>
      `Qual Capa de Realização você gostaria de comprar por ${gp} moedas?`,
    es: (_m, gp) =>
      `¿Qué Capa de Logro te gustaría comprar por ${gp} monedas?`,
  },
  {
    pattern: /^A (.+) costs ([\d,]+) coins\. Bring the coins in your inventory and I shall gladly bestow it upon you!$/,
    'pt-BR': (_m, cape, gp) =>
      `Um(a) ${cape} custa ${gp} moedas. Traga as moedas no seu inventário e eu terei prazer em concedê-lo(a) a você!`,
    es: (_m, cape, gp) =>
      `Un(a) ${cape} cuesta ${gp} monedas. ¡Trae las monedas en tu inventario y con mucho gusto te lo(a) otorgaré!`,
  },
  {
    pattern: /^Wear your (.+) with pride, (.+)!$/,
    'pt-BR': (_m, cape, name) => `Vista sua ${cape} com orgulho, ${name}!`,
    es: (_m, cape, name) => `¡Lleva tu ${cape} con orgullo, ${name}!`,
  },
  {
    pattern: /^Complete all 4 classic Lumbridge quests first — you still need: (.+)\.$/,
    'pt-BR': (_m, missing) =>
      `Complete todas as 4 missões clássicas de Lumbridge primeiro — ainda faltam: ${missing}.`,
    es: (_m, missing) =>
      `Completa primero las 4 misiones clásicas de Lumbridge — todavía te faltan: ${missing}.`,
  },
  {
    pattern: /^You have spent (\d+) days? in Gielinor since your arrival!$/,
    'pt-BR': (_m, days) =>
      `Você passou ${days} ${days === '1' ? 'dia' : 'dias'} em Gielinor desde a sua chegada!`,
    es: (_m, days) =>
      `¡Has pasado ${days} ${days === '1' ? 'día' : 'días'} en Gielinor desde tu llegada!`,
  },
  {
    pattern: /^You arrived in Gielinor (\d+) days? ago([!.])$/,
    'pt-BR': (_m, days, punct) =>
      `Você chegou em Gielinor há ${days} ${days === '1' ? 'dia' : 'dias'}${punct}`,
    es: (_m, days, punct) =>
      `Llegaste a Gielinor hace ${days} ${days === '1' ? 'día' : 'días'}${punct}`,
  },
  {
    pattern: /^You arrived in Gielinor (\d+) days? ago — (\d+) hours? and (\d+) minutes? of adventure!$/,
    'pt-BR': (_m, days, hrs, mins) =>
      `Você chegou em Gielinor há ${days} ${days === '1' ? 'dia' : 'dias'} — ${hrs} ${hrs === '1' ? 'hora' : 'horas'} e ${mins} ${mins === '1' ? 'minuto' : 'minutos'} de aventura!`,
    es: (_m, days, hrs, mins) =>
      `¡Llegaste a Gielinor hace ${days} ${days === '1' ? 'día' : 'días'} — ${hrs} ${hrs === '1' ? 'hora' : 'horas'} y ${mins} ${mins === '1' ? 'minuto' : 'minutos'} de aventura!`,
  },
];
