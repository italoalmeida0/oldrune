// Open OldRune — Wave 17 Dialogue, Quest & Gameplay Translations (Part 2: F2P Expansion, Bonus & Endgame)
// Covers 100% of user-facing strings in:
//   - server/systems/quests_f2p_expansion.ts
//   - server/systems/bonus_expansion.ts
//   - server/systems/wave6_endgame.ts
// Rule: Translate 100% of prose, instructions, dialogue lines, options, prompts & chat messages into natural
//       pt-BR and es while preserving ALL proper names (NPCs, Items, Places, Quests, Skills, Spells, Prayers)
//       in original English.

export type ExactTranslationMap = Record<string, { 'pt-BR': string; es: string }>;

export interface PatternTranslationRule {
  pattern: RegExp;
  'pt-BR': string | ((...args: string[]) => string);
  es: string | ((...args: string[]) => string);
}

export const EXACT_MAP: ExactTranslationMap = {
  // =========================================================================
  // 1. TELEPORT GUARDS & STRONGHOLD OF SECURITY QUIZ (001–085)
  // =========================================================================
  'Complete Tutorial Island before teleporting to the mainland!': {
    'pt-BR': 'Complete Tutorial Island antes de teleportar para o continente!',
    es: '¡Completa Tutorial Island antes de teletransportarte al continente!',
  },
  'A mysterious force blocks your teleport above level 20 Wilderness!': {
    'pt-BR': 'Uma força misteriosa bloqueia seu teleporte acima do nível 20 de Wilderness!',
    es: '¡Una fuerza misteriosa bloquea tu teletransporte por encima del nivel 20 de Wilderness!',
  },
  'A teleport block has been cast on you!': {
    'pt-BR': 'Um bloqueio de teleporte foi lançado em você!',
    es: '¡Se ha lanzado un bloqueo de teletransporte sobre ti!',
  },
  'What do I do if a moderator asks me for my account details?': {
    'pt-BR': 'O que devo fazer se um moderador pedir os dados da minha conta?',
    es: '¿Qué debo hacer si un moderador me pide los datos de mi cuenta?',
  },
  'Tell them whatever they ask.': {
    'pt-BR': 'Contar tudo o que ele pedir.',
    es: 'Decirle todo lo que pregunte.',
  },
  'Politely refuse — staff will NEVER ask for your password.': {
    'pt-BR': 'Recusar educadamente — a equipe NUNCA pedirá sua senha.',
    es: 'Rechazar educadamente — el equipo NUNCA te pedirá tu contraseña.',
  },
  'Give them only my recovery questions.': {
    'pt-BR': 'Passar apenas minhas perguntas de recuperação.',
    es: 'Darle solo mis preguntas de recuperación.',
  },
  'My friend gave me a link to a site promising free gold. What should I do?': {
    'pt-BR': 'Meu amigo me mandou um link de um site prometendo ouro grátis. O que devo fazer?',
    es: 'Mi amigo me pasó un enlace a un sitio que promete oro gratis. ¿Qué debo hacer?',
  },
  'Do not visit it and report the phishing attempt.': {
    'pt-BR': 'Não acessar e denunciar a tentativa de phishing.',
    es: 'No visitarlo y reportar el intento de phishing.',
  },
  'Log in quickly before the offer expires.': {
    'pt-BR': 'Fazer login rápido antes que a oferta acabe.',
    es: 'Iniciar sesión rápido antes de que expire la oferta.',
  },
  'Share the link with my clan first.': {
    'pt-BR': 'Compartilhar o link com meu clã primeiro.',
    es: 'Compartir el enlace con mi clan primero.',
  },
  'Who is it safe to share your account password with?': {
    'pt-BR': 'Com quem é seguro compartilhar a senha da sua conta?',
    es: '¿Con quién es seguro compartir la contraseña de tu cuenta?',
  },
  'Your best friend in real life.': {
    'pt-BR': 'Com seu melhor amigo na vida real.',
    es: 'Con tu mejor amigo en la vida real.',
  },
  'Nobody — never share your password with anyone.': {
    'pt-BR': 'Ninguém — nunca compartilhe sua senha com ninguém.',
    es: 'Nadie — nunca compartas tu contraseña con nadie.',
  },
  'Your clan leader for boss events.': {
    'pt-BR': 'Com o líder do seu clã para eventos de chefe.',
    es: 'Con el líder de tu clan para eventos de jefes.',
  },
  'What is the safest way to set a Bank PIN?': {
    'pt-BR': 'Qual é a forma mais segura de definir um Bank PIN?',
    es: '¿Cuál es la forma más segura de configurar un Bank PIN?',
  },
  'Use 1234 so you never forget it.': {
    'pt-BR': 'Usar 1234 para nunca esquecer.',
    es: 'Usar 1234 para nunca olvidarlo.',
  },
  'Use a unique 4-digit code not tied to your birthday.': {
    'pt-BR': 'Usar um código único de 4 dígitos sem relação com sua data de nascimento.',
    es: 'Usar un código único de 4 dígitos que no esté relacionado con tu cumpleaños.',
  },
  'Tell a trusted friend your PIN as backup.': {
    'pt-BR': 'Contar seu PIN a um amigo de confiança como backup.',
    es: 'Decirle tu PIN a un amigo de confianza como respaldo.',
  },
  'A player offers to double your coins if you trade them first. What is this?': {
    'pt-BR': 'Um jogador oferece dobrar suas moedas se você trocá-las primeiro. O que é isso?',
    es: 'Un jugador ofrece duplicar tus monedas si se las intercambias primero. ¿Qué es esto?',
  },
  'A classic scam — decline and report them.': {
    'pt-BR': 'Um golpe clássico — recuse e denuncie o jogador.',
    es: 'Una estafa clásica — recházalo y repórtalo.',
  },
  'A generous community event.': {
    'pt-BR': 'Um evento generoso da comunidade.',
    es: 'Un generoso evento comunitario.',
  },
  'A built-in Grand Exchange feature.': {
    'pt-BR': 'Um recurso oficial do Grand Exchange.',
    es: 'Una función integrada del Grand Exchange.',
  },
  'What should you always check on the second trade confirmation screen?': {
    'pt-BR': 'O que você deve sempre verificar na segunda tela de confirmação de troca?',
    es: '¿Qué debes revisar siempre en la segunda pantalla de confirmación de intercambio?',
  },
  'Nothing, just click Accept fast.': {
    'pt-BR': 'Nada, apenas clique em Aceitar rápido.',
    es: 'Nada, solo haz clic en Aceptar rápido.',
  },
  'Verify every single item, quantity, and total value carefully.': {
    'pt-BR': 'Conferir cada item, quantidade e valor total com atenção.',
    es: 'Verificar cuidadosamente cada objeto, cantidad y valor total.',
  },
  "Only check the other player's combat level.": {
    'pt-BR': 'Verificar apenas o nível de combate do outro jogador.',
    es: 'Revisar solo el nivel de combate del otro jugador.',
  },
  'Someone says they can trim your Rune armour for free if you drop it. What do you do?': {
    'pt-BR': 'Alguém diz que pode adornar sua Rune armour de graça se você jogá-la no chão. O que fazer?',
    es: 'Alguien dice que puede adornar tu Rune armour gratis si la tiras al suelo. ¿Qué haces?',
  },
  'Drop it in a quiet corner.': {
    'pt-BR': 'Jogar em um canto tranquilo.',
    es: 'Tirarla en un rincón tranquilo.',
  },
  'Refuse — players cannot trim armour; it is a lure/scam.': {
    'pt-BR': 'Recusar — jogadores não podem adornar armaduras; é uma armadilha/golpe.',
    es: 'Rechazar — los jugadores no pueden adornar armaduras; es una trampa/estafa.',
  },
  'Trade it to them without collateral.': {
    'pt-BR': 'Trocar com ele sem nenhuma garantia.',
    es: 'Intercambiársela sin garantía.',
  },
  'What should you do when leaving a public or shared computer?': {
    'pt-BR': 'O que você deve fazer ao sair de um computador público ou compartilhado?',
    es: '¿Qué debes hacer al dejar una computadora pública o compartida?',
  },
  'Leave the game logged in to train AFK.': {
    'pt-BR': 'Deixar o jogo conectado para treinar AFK.',
    es: 'Dejar el juego abierto para entrenar AFK.',
  },
  'Log out completely and close the browser.': {
    'pt-BR': 'Sair completamente da conta e fechar o navegador.',
    es: 'Cerrar sesión por completo y cerrar el navegador.',
  },
  'Just minimize the tab.': {
    'pt-BR': 'Apenas minimizar a aba.',
    es: 'Solo minimizar la pestaña.',
  },
  'Why should you enable Two-Factor Authentication on your account?': {
    'pt-BR': 'Por que você deve ativar a Autenticação em Dois Fatores na sua conta?',
    es: '¿Por qué deberías activar la Autenticación de Dos Factores en tu cuenta?',
  },
  'It adds a crucial second layer of protection against hijackers.': {
    'pt-BR': 'Adiciona uma segunda camada crucial de proteção contra invasores.',
    es: 'Añade una segunda capa crucial de protección contra intrusos.',
  },
  'It doubles your melee max hit.': {
    'pt-BR': 'Dobra seu dano máximo corpo a corpo.',
    es: 'Duplica tu golpe máximo cuerpo a cuerpo.',
  },
  'It lets you skip quest requirements.': {
    'pt-BR': 'Permite pular requisitos de missões.',
    es: 'Te permite saltar requisitos de misiones.',
  },
  'Should you use the same password for your game account and your email?': {
    'pt-BR': 'Você deve usar a mesma senha para a conta do jogo e para o seu e-mail?',
    es: '¿Deberías usar la misma contraseña para tu cuenta del juego y tu correo electrónico?',
  },
  'Yes, it is easier to type.': {
    'pt-BR': 'Sim, é mais fácil de digitar.',
    es: 'Sí, es más fácil de escribir.',
  },
  'No — always use unique, strong passwords for both.': {
    'pt-BR': 'Não — sempre use senhas únicas e fortes para ambos.',
    es: 'No — usa siempre contraseñas únicas y seguras para ambos.',
  },
  'Only if the password has numbers.': {
    'pt-BR': 'Apenas se a senha tiver números.',
    es: 'Solo si la contraseña tiene números.',
  },
  'What happens if you download an unofficial "auto-clicker" or cheat client?': {
    'pt-BR': 'O que acontece se você baixar um "auto-clicker" ou cliente de trapaça não oficial?',
    es: '¿Qué sucede si descargas un "auto-clicker" o cliente de trampas no oficial?',
  },
  'It risks keyloggers, malware, and a permanent account ban.': {
    'pt-BR': 'Há risco de keyloggers, malware e banimento permanente da conta.',
    es: 'Te arriesgas a keyloggers, malware y un baneo permanente de la cuenta.',
  },
  'It is completely safe and encouraged.': {
    'pt-BR': 'É completamente seguro e recomendado.',
    es: 'Es completamente seguro y recomendable.',
  },
  'It protects your items in the Wilderness.': {
    'pt-BR': 'Protege seus itens na Wilderness.',
    es: 'Protege tus objetos en la Wilderness.',
  },
  'Someone asks you to bring your best gear across the Wilderness Ditch for a video. What is this?': {
    'pt-BR': 'Alguém pede para você levar seu melhor equipamento além do Wilderness Ditch para um vídeo. O que é isso?',
    es: 'Alguien te pide llevar tu mejor equipo más allá del Wilderness Ditch para un video. ¿Qué es esto?',
  },
  'A fun movie shoot.': {
    'pt-BR': 'Uma gravação de vídeo divertida.',
    es: 'Una divertida grabación de video.',
  },
  "A dangerous PvP lure — never bring items you aren't willing to lose.": {
    'pt-BR': 'Uma armadilha PvP perigosa — nunca leve itens que não está disposto a perder.',
    es: 'Una peligrosa trampa PvP — nunca lleves objetos que no estés dispuesto a perder.',
  },
  'A safe minigame.': {
    'pt-BR': 'Um minigame seguro.',
    es: 'Un minijuego seguro.',
  },
  'If you die skulled in the Wilderness without Protect Item, how many tradeable items do you keep?': {
    'pt-BR': 'Se você morrer com caveira na Wilderness sem Protect Item, quantos itens negociáveis você mantém?',
    es: 'Si mueres con calavera en la Wilderness sin Protect Item, ¿cuántos objetos comerciables conservas?',
  },
  '3 items.': {
    'pt-BR': '3 itens.',
    es: '3 objetos.',
  },
  '4 items.': {
    'pt-BR': '4 itens.',
    es: '4 objetos.',
  },
  '0 items — always check Items Kept on Death!': {
    'pt-BR': '0 itens — sempre confira Itens Mantidos ao Morrer!',
    es: '0 objetos — ¡revisa siempre Objetos Conservados al Morir!',
  },
  'What should you do if you suspect your account password has been compromised?': {
    'pt-BR': 'O que você deve fazer se suspeitar que a senha da sua conta foi comprometida?',
    es: '¿Qué debes hacer si sospechas que la contraseña de tu cuenta se ha visto comprometida?',
  },
  'Change your password and email password immediately.': {
    'pt-BR': 'Trocar imediatamente sua senha e a senha do seu e-mail.',
    es: 'Cambiar inmediatamente tu contraseña y la de tu correo electrónico.',
  },
  'Ignore it and keep playing.': {
    'pt-BR': 'Ignorar e continuar jogando.',
    es: 'Ignorarlo y seguir jugando.',
  },
  'Post your password in public chat to test it.': {
    'pt-BR': 'Publicar sua senha no chat público para testar.',
    es: 'Publicar tu contraseña en el chat público para probarla.',
  },
  'Can you reclaim Fancy Boots or Fighting Boots if you lose them?': {
    'pt-BR': 'Você pode recuperar Fancy Boots ou Fighting Boots se perdê-las?',
    es: '¿Puedes recuperar Fancy Boots o Fighting Boots si las pierdes?',
  },
  'No, they are gone forever.': {
    'pt-BR': 'Não, elas se perdem para sempre.',
    es: 'No, se pierden para siempre.',
  },
  'Yes! Return to the Cradle of Life on Floor 4 to reclaim or swap styles for free.': {
    'pt-BR': 'Sim! Volte ao Cradle of Life no 4º andar para recuperar ou trocar de estilo de graça.',
    es: '¡Sí! Vuelve al Cradle of Life en el 4.º piso para recuperarlas o cambiar de estilo gratis.',
  },
  'Only by buying them for 100,000 coins.': {
    'pt-BR': 'Somente comprando por 100.000 moedas.',
    es: 'Solo comprándolas por 100.000 monedas.',
  },
  'Is buying or selling in-game accounts or gold for real money allowed?': {
    'pt-BR': 'Comprar ou vender contas ou ouro do jogo por dinheiro real é permitido?',
    es: '¿Está permitido comprar o vender cuentas u oro del juego por dinero real?',
  },
  'No — Real World Trading violates the rules and leads to scams & bans.': {
    'pt-BR': 'Não — comércio por dinheiro real viola as regras e leva a golpes e banimentos.',
    es: 'No — el comercio con dinero real infringe las reglas y provoca estafas y baneos.',
  },
  'Yes, if both players agree.': {
    'pt-BR': 'Sim, se ambos os jogadores concordarem.',
    es: 'Sí, si ambos jugadores están de acuerdo.',
  },
  'Only on weekends.': {
    'pt-BR': 'Somente nos fins de semana.',
    es: 'Solo los fines de semana.',
  },
  'The Gate of Security approves your wisdom and lets you pass!': {
    'pt-BR': 'O Gate of Security aprova sua sabedoria e deixa você passar!',
    es: '¡El Gate of Security aprueba tu sabiduría y te deja pasar!',
  },
  'Incorrect! The security barrier jolts you — think carefully about account safety!': {
    'pt-BR': 'Incorreto! A barreira de segurança dá um choque em você — pense bem sobre segurança de conta!',
    es: '¡Incorrecto! La barrera de seguridad te sacude — ¡piensa bien sobre la seguridad de tu cuenta!',
  },
  'You have already claimed the Gift of Peace (2,000 coins & Flap emote).': {
    'pt-BR': 'Você já resgatou o Gift of Peace (2.000 moedas e o emote Flap).',
    es: 'Ya has reclamado el Gift of Peace (2.000 monedas y el gesto Flap).',
  },
  'You open the Gift of Peace and claim 2,000 coins + unlocked the Flap emote & Floor 1 shortcut portal!': {
    'pt-BR': 'Você abre o Gift of Peace e recebe 2.000 moedas + desbloqueia o emote Flap e o portal de atalho do 1º andar!',
    es: '¡Abres el Gift of Peace y obtienes 2.000 monedas + desbloqueas el gesto Flap y el portal atajo del 1.er piso!',
  },
  'You have already claimed the Grain of Plenty (3,000 coins & Slap Head emote).': {
    'pt-BR': 'Você já resgatou o Grain of Plenty (3.000 moedas e o emote Slap Head).',
    es: 'Ya has reclamado el Grain of Plenty (3.000 monedas y el gesto Slap Head).',
  },
  'You search the Grain of Plenty and claim 3,000 coins + unlocked the Slap Head emote & Floor 2 portal!': {
    'pt-BR': 'Você vasculha o Grain of Plenty e recebe 3.000 moedas + desbloqueia o emote Slap Head e o portal do 2º andar!',
    es: '¡Registras el Grain of Plenty y obtienes 3.000 monedas + desbloqueas el gesto Slap Head y el portal del 2.º piso!',
  },
  'The Box of Health restores your Hitpoints and Prayer points!': {
    'pt-BR': 'A Box of Health restaura seus pontos de Hitpoints e Prayer!',
    es: '¡La Box of Health restaura tus puntos de Hitpoints y Prayer!',
  },
  'You open the Box of Health: 5,000 coins, full HP/Prayer restore, Idea emote & Floor 3 portal unlocked!': {
    'pt-BR': 'Você abre a Box of Health: 5.000 moedas, restauração completa de HP/Prayer, emote Idea e portal do 3º andar desbloqueados!',
    es: '¡Abres la Box of Health: 5.000 monedas, restauración total de HP/Prayer, gesto Idea y portal del 3.er piso desbloqueados!',
  },
  'You unlocked the Stomp emote at the Cradle of Life!': {
    'pt-BR': 'Você desbloqueou o emote Stomp no Cradle of Life!',
    es: '¡Desbloqueaste el gesto Stomp en el Cradle of Life!',
  },
  'As your hand touches the ancient cradle, two pairs of legendary boots shimmer before you.': {
    'pt-BR': 'Ao tocar o antigo berço, dois pares de botas lendárias brilham diante de você.',
    es: 'Al tocar la antigua cuna, dos pares de botas legendarias brillan ante ti.',
  },
  'Both pairs share identical defence stats — choose your style (you can return to swap anytime!):': {
    'pt-BR': 'Ambos os pares têm os mesmos atributos de defesa — escolha seu estilo (você pode voltar para trocar quando quiser!):',
    es: 'Ambos pares tienen exactamente las mismas estadísticas de defensa — elige tu estilo (¡puedes volver a cambiarlos cuando quieras!):',
  },
  'Keep my Fancy Boots': {
    'pt-BR': 'Manter minhas Fancy Boots',
    es: 'Conservar mis Fancy Boots',
  },
  'Take the colourful Fancy Boots!': {
    'pt-BR': 'Pegar as coloridas Fancy Boots!',
    es: '¡Tomar las coloridas Fancy Boots!',
  },
  'Keep my Fighting Boots': {
    'pt-BR': 'Manter minhas Fighting Boots',
    es: 'Conservar mis Fighting Boots',
  },
  'Take the spiked Fighting Boots!': {
    'pt-BR': 'Pegar as Fighting Boots com espinhos!',
    es: '¡Tomar las Fighting Boots con púas!',
  },
  'Decide later.': {
    'pt-BR': 'Decidir depois.',
    es: 'Decidir más tarde.',
  },
  'You claim a pair of dazzling Fancy boots from the Cradle of Life!': {
    'pt-BR': 'Você pega um par de deslumbrantes Fancy boots do Cradle of Life!',
    es: '¡Reclamas un par de deslumbrantes Fancy boots del Cradle of Life!',
  },
  'You claim a pair of fierce Fighting boots from the Cradle of Life!': {
    'pt-BR': 'Você pega um par de ferozes Fighting boots do Cradle of Life!',
    es: '¡Reclamas un par de feroces Fighting boots del Cradle of Life!',
  },

  // =========================================================================
  // 2. CANOES, CHRONICLE, SKULL SCEPTRE & ANTIQUE LAMP (086–100)
  // =========================================================================
  'Log canoe': { 'pt-BR': 'Log canoe', es: 'Log canoe' },
  'Dugout canoe': { 'pt-BR': 'Dugout canoe', es: 'Dugout canoe' },
  'Stable dugout': { 'pt-BR': 'Stable dugout', es: 'Stable dugout' },
  'Waka canoe': { 'pt-BR': 'Waka canoe', es: 'Waka canoe' },
  'Wilderness Pond (Lvl 35)': {
    'pt-BR': 'Wilderness Pond (Nív. 35)',
    es: 'Wilderness Pond (Niv. 35)',
  },
  'Antique Lamp (300 XP)': {
    'pt-BR': 'Antique Lamp (300 XP)',
    es: 'Antique Lamp (300 XP)',
  },
  'Make Dough': {
    'pt-BR': 'Fazer Massa',
    es: 'Hacer Masa',
  },
  'You need a Woodcutting axe that you can use to shape a canoe.': {
    'pt-BR': 'Você precisa de um machado de Woodcutting que possa usar para esculpir uma canoa.',
    es: 'Necesitas un hacha de Woodcutting que puedas usar para tallar una canoa.',
  },
  'You need at least level 12 Woodcutting to build a Log canoe.': {
    'pt-BR': 'Você precisa de pelo menos nível 12 de Woodcutting para construir uma Log canoe.',
    es: 'Necesitas al menos nivel 12 de Woodcutting para construir una Log canoe.',
  },
  'You are already at that canoe station!': {
    'pt-BR': 'Você já está nessa estação de canoas!',
    es: '¡Ya estás en esa estación de canoas!',
  },
  'You must be standing next to a River Lum canoe station to launch a canoe.': {
    'pt-BR': 'Você precisa estar ao lado de uma estação de canoas do River Lum para lançar uma canoa.',
    es: 'Debes estar junto a una estación de canoas del River Lum para botar una canoa.',
  },
  'You need an axe to shape a canoe.': {
    'pt-BR': 'Você precisa de um machado para esculpir uma canoa.',
    es: 'Necesitas un hacha para tallar una canoa.',
  },
  'Only a Waka canoe (57 Woodcutting) can navigate into the Level 35 Wilderness!': {
    'pt-BR': 'Somente uma Waka canoe (57 Woodcutting) consegue navegar até o nível 35 da Wilderness!',
    es: '¡Solo una Waka canoe (57 Woodcutting) puede navegar hasta el nivel 35 de la Wilderness!',
  },
  'Your Chronicle is out of charges! Use Teleport cards (from Diango in Draynor) on it.': {
    'pt-BR': 'Seu Chronicle está sem cargas! Use Teleport cards (com Diango em Draynor) nele.',
    es: '¡Tu Chronicle no tiene cargas! Usa Teleport cards (de Diango en Draynor) en él.',
  },
  'Your Skull sceptre has no charges left! Recharge it with any sceptre piece from Stronghold monsters.': {
    'pt-BR': 'Seu Skull sceptre não tem mais cargas! Recarregue-o com qualquer peça de cetro dos monstros da Stronghold.',
    es: '¡Tu Skull sceptre se quedó sin cargas! Recárgalo con cualquier pieza de cetro de los monstruos de la Stronghold.',
  },
  'Your Skull sceptre crumbles to dust as you arrive in Barbarian Village!': {
    'pt-BR': 'Seu Skull sceptre se desfaz em pó assim que você chega em Barbarian Village!',
    es: '¡Tu Skull sceptre se convierte en polvo al llegar a Barbarian Village!',
  },
  'More skills...': {
    'pt-BR': 'Mais habilidades...',
    es: 'Más habilidades...',
  },
  'A golden genie whispers: "Choose a skill to bless with 300 experience!"': {
    'pt-BR': 'Um gênio dourado sussurra: "Escolha uma habilidade para abençoar com 300 de experiência!"',
    es: 'Un genio dorado susurra: "¡Elige una habilidad para bendecirla con 300 de experiencia!"',
  },

  // =========================================================================
  // 3. RELDO, SHIELD OF ARRAV & KING ROALD (101–159)
  // =========================================================================
  'Ah, the Imcando Dwarves! A proud race of master smiths, sadly thought to be mostly extinct.': {
    'pt-BR': 'Ah, os Imcando Dwarves! Uma orgulhosa raça de mestres ferreiros, infelizmente considerada quase extinta.',
    es: '¡Ah, los Imcando Dwarves! Una orgullosa raza de maestros herreros, lamentablemente dada por casi extinta.',
  },
  'I did hear rumours that a lone Imcando dwarf named Thurgo still lives in a hut on Mudskipper Point, south of Port Sarim.': {
    'pt-BR': 'Ouvi rumores de que um anão Imcando solitário chamado Thurgo ainda vive em uma cabana em Mudskipper Point, ao sul de Port Sarim.',
    es: 'Escuché rumores de que un enano Imcando solitario llamado Thurgo aún vive en una cabaña en Mudskipper Point, al sur de Port Sarim.',
  },
  'Tip: Imcando dwarves adore Redberry Pie above all else!': {
    'pt-BR': 'Dica: anões Imcando adoram Redberry Pie acima de tudo!',
    es: 'Consejo: ¡los enanos Imcando adoran la Redberry Pie por encima de todo!',
  },
  'Reldo told you to visit Thurgo on Mudskipper Point with a Redberry pie!': {
    'pt-BR': 'Reldo disse para você visitar Thurgo em Mudskipper Point com uma Redberry pie!',
    es: '¡Reldo te dijo que visites a Thurgo en Mudskipper Point con una Redberry pie!',
  },
  'Welcome to the Varrock Palace Library! Looking for an adventure?': {
    'pt-BR': 'Bem-vindo à Biblioteca do Varrock Palace! Procurando uma aventura?',
    es: '¡Bienvenido a la Biblioteca del Varrock Palace! ¿Buscas una aventura?',
  },
  'I recently found a book about the legendary Shield of Arrav — stolen long ago and split between two rival gangs in Varrock!': {
    'pt-BR': 'Encontrei recentemente um livro sobre o lendário Shield of Arrav — roubado há muito tempo e dividido entre duas gangues rivais em Varrock!',
    es: 'Hace poco encontré un libro sobre el legendario Shield of Arrav — ¡robado hace mucho tiempo y dividido entre dos bandas rivales en Varrock!',
  },
  'Yes! I will recover the Shield of Arrav!': {
    'pt-BR': 'Sim! Eu vou recuperar o Shield of Arrav!',
    es: '¡Sí! ¡Recuperaré el Shield of Arrav!',
  },
  'Do you have a Strange Device for Beginner Clues?': {
    'pt-BR': 'Você tem um Strange Device para Beginner Clues?',
    es: '¿Tienes un Strange Device para Beginner Clues?',
  },
  'Just browsing, thanks.': {
    'pt-BR': 'Só dando uma olhada, obrigado.',
    es: 'Solo estoy mirando, gracias.',
  },
  'Quest Started: Shield of Arrav! Speak to Baraek in Varrock Square (Phoenix Gang) or Charlie the Tramp (Black Arm Gang).': {
    'pt-BR': 'Missão Iniciada: Shield of Arrav! Fale com Baraek em Varrock Square (Phoenix Gang) ou Charlie the Tramp (Black Arm Gang).',
    es: '¡Misión iniciada: Shield of Arrav! Habla con Baraek en Varrock Square (Phoenix Gang) o con Charlie the Tramp (Black Arm Gang).',
  },
  'Reldo hands you a Strange device for Hot & Cold beginner clue scrolls!': {
    'pt-BR': 'Reldo entrega a você um Strange device para pistas de iniciante Quente e Frio!',
    es: '¡Reldo te entrega un Strange device para pistas de principiante Frío y Caliente!',
  },
  'You already own a Strange device.': {
    'pt-BR': 'Você já possui um Strange device.',
    es: 'Ya tienes un Strange device.',
  },
  'Talk to Baraek in Varrock Square about the Phoenix Gang, or Charlie the Tramp by Varrock South Gate about the Black Arm Gang.': {
    'pt-BR': 'Fale com Baraek em Varrock Square sobre a Phoenix Gang, ou com Charlie the Tramp perto do portão sul de Varrock sobre a Black Arm Gang.',
    es: 'Habla con Baraek en Varrock Square sobre la Phoenix Gang, o con Charlie the Tramp junto a la puerta sur de Varrock sobre la Black Arm Gang.',
  },
  'Once you recover both halves of the Shield of Arrav, bring them to Curator Haig Halen at Varrock Museum!': {
    'pt-BR': 'Assim que recuperar as duas metades do Shield of Arrav, leve-as para Curator Haig Halen no Varrock Museum!',
    es: 'Una vez que recuperes ambas mitades del Shield of Arrav, ¡llévaselas a Curator Haig Halen en el Varrock Museum!',
  },
  'Could I get a Strange Device for Clue Scrolls?': {
    'pt-BR': 'Posso pegar um Strange Device para Clue Scrolls?',
    es: '¿Podría conseguir un Strange Device para Clue Scrolls?',
  },
  'Thanks Reldo!': {
    'pt-BR': 'Obrigado, Reldo!',
    es: '¡Gracias, Reldo!',
  },
  'Reldo hands you a Strange device.': {
    'pt-BR': 'Reldo entrega a você um Strange device.',
    es: 'Reldo te entrega un Strange device.',
  },
  'Hello again, scholar! King Roald is thrilled to have the Shield of Arrav back in Varrock.': {
    'pt-BR': 'Olá novamente, estudioso! King Roald está radiante por ter o Shield of Arrav de volta em Varrock.',
    es: '¡Hola de nuevo, erudito! King Roald está encantado de tener el Shield of Arrav de vuelta en Varrock.',
  },
  'Could I borrow a Strange Device?': {
    'pt-BR': 'Posso pegar emprestado um Strange Device?',
    es: '¿Me prestas un Strange Device?',
  },
  'Farewell.': {
    'pt-BR': 'Adeus.',
    es: 'Adiós.',
  },
  'Fine furs for sale! Bear fur, wolf fur, finest pelts in Varrock!': {
    'pt-BR': 'Peles finas à venda! Pele de urso, pele de lobo, as melhores peles de Varrock!',
    es: '¡Pieles finas a la venta! ¡Piel de oso, piel de lobo, las mejores pieles de Varrock!',
  },
  'Wait... are you asking about the Phoenix Gang? Information costs 20 coins...': {
    'pt-BR': 'Espere... você está perguntando sobre a Phoenix Gang? Informação custa 20 moedas...',
    es: 'Espera... ¿preguntas por la Phoenix Gang? La información cuesta 20 monedas...',
  },
  'Pay 20 coins for Phoenix Gang info.': {
    'pt-BR': 'Pagar 20 moedas por informações da Phoenix Gang.',
    es: 'Pagar 20 monedas por información de la Phoenix Gang.',
  },
  'Can I see your fur stall?': {
    'pt-BR': 'Posso ver sua banca de peles?',
    es: '¿Puedo ver tu puesto de pieles?',
  },
  'No thanks.': {
    'pt-BR': 'Não, obrigado.',
    es: 'No, gracias.',
  },
  'You need 20 coins to bribe Baraek.': {
    'pt-BR': 'Você precisa de 20 moedas para subornar Baraek.',
    es: 'Necesitas 20 monedas para sobornar a Baraek.',
  },
  'Baraek whispers: "Head down the ladder south of the Blue Moon Inn and speak to Straven. Mention you know who they are!"': {
    'pt-BR': 'Baraek sussurra: "Desça a escada ao sul da Blue Moon Inn e fale com Straven. Diga que você sabe quem eles são!"',
    es: 'Baraek susurra: "¡Baja por la escalera al sur de la Blue Moon Inn y habla con Straven. Dile que sabes quiénes son!"',
  },
  'Well done! You dealt with Jonny the Beard and recovered our Intel Report!': {
    'pt-BR': 'Muito bem! Você deu conta de Jonny the Beard e recuperou nosso Intel Report!',
    es: '¡Bien hecho! ¡Acabaste con Jonny the Beard y recuperaste nuestro Intel Report!',
  },
  'Welcome to the Phoenix Gang. Take the Weapon Store Key and our Left Half of the Shield of Arrav!': {
    'pt-BR': 'Bem-vindo à Phoenix Gang. Pegue a Weapon Store Key e nossa metade esquerda do Shield of Arrav!',
    es: 'Bienvenido a la Phoenix Gang. ¡Toma la Weapon Store Key y nuestra mitad izquierda del Shield of Arrav!',
  },
  'Tip: You can trade the Right Half with a Black Arm member — OR ask Katrine/Curator Haig Halen for solo assistance!': {
    'pt-BR': 'Dica: você pode trocar a metade direita com um membro da Black Arm — OU pedir ajuda solo a Katrine ou Curator Haig Halen!',
    es: 'Consejo: puedes intercambiar la mitad derecha con un miembro de la Black Arm — ¡O pedir ayuda en solitario a Katrine o a Curator Haig Halen!',
  },
  'You joined the Phoenix Gang and obtained the Left Half of the Shield of Arrav!': {
    'pt-BR': 'Você entrou na Phoenix Gang e obteve a metade esquerda do Shield of Arrav!',
    es: '¡Te uniste a la Phoenix Gang y obtuviste la mitad izquierda del Shield of Arrav!',
  },
  'Who let you in here? Want to join the Phoenix Gang?': {
    'pt-BR': 'Quem deixou você entrar aqui? Quer se juntar à Phoenix Gang?',
    es: '¿Quién te dejó entrar aquí? ¿Quieres unirte a la Phoenix Gang?',
  },
  'Prove yourself: go to the Blue Moon Inn, defeat Jonny the Beard, and bring me his Intel Report!': {
    'pt-BR': 'Prove seu valor: vá até a Blue Moon Inn, derrote Jonny the Beard e traga o Intel Report dele para mim!',
    es: 'Demuestra tu valía: ve a la Blue Moon Inn, derrota a Jonny the Beard y tráeme su Intel Report!',
  },
  'Consider it done!': {
    'pt-BR': 'Considere feito!',
    es: '¡Dalo por hecho!',
  },
  'Maybe later.': {
    'pt-BR': 'Talvez depois.',
    es: 'Quizás más tarde.',
  },
  'Straven tasked you with defeating Jonny the Beard in the Blue Moon Inn for his Intel report!': {
    'pt-BR': 'Straven incumbiu você de derrotar Jonny the Beard na Blue Moon Inn pelo Intel report dele!',
    es: '¡Straven te encargó derrotar a Jonny the Beard en la Blue Moon Inn por su Intel report!',
  },
  'Need another copy of the Phoenix left half of the shield? Take this one and stay discreet.': {
    'pt-BR': 'Precisa de outra cópia da metade esquerda do escudo da Phoenix? Pegue esta e seja discreto.',
    es: '¿Necesitas otra copia de la mitad izquierda del escudo de la Phoenix? Toma esta y sé discreto.',
  },
  'Keep your head down, Phoenix brother.': {
    'pt-BR': 'Mantenha a discrição, irmão da Phoenix.',
    es: 'Mantén un perfil bajo, hermano de la Phoenix.',
  },
  'Two genuine Phoenix Crossbows! You have guts — welcome to the Black Arm Gang!': {
    'pt-BR': 'Duas Phoenix Crossbows genuínas! Você tem coragem — bem-vindo à Black Arm Gang!',
    es: '¡Dos Phoenix Crossbows auténticas! Tienes agallas — ¡bienvenido a la Black Arm Gang!',
  },
  'Take our Right Half of the Shield of Arrav from the vault!': {
    'pt-BR': 'Pegue nossa metade direita do Shield of Arrav do cofre!',
    es: '¡Toma nuestra mitad derecha del Shield of Arrav de la bóveda!',
  },
  'You joined the Black Arm Gang and obtained the Right Half of the Shield of Arrav!': {
    'pt-BR': 'Você entrou na Black Arm Gang e obteve a metade direita do Shield of Arrav!',
    es: '¡Te uniste a la Black Arm Gang y obtuviste la mitad derecha del Shield of Arrav!',
  },
  'Want to join the Black Arm Gang? Steal 2 Phoenix Crossbows from the Phoenix Weapon Store in south-east Varrock and bring them to me!': {
    'pt-BR': 'Quer entrar para a Black Arm Gang? Roube 2 Phoenix Crossbows da Phoenix Weapon Store no sudeste de Varrock e traga para mim!',
    es: '¿Quieres unirte a la Black Arm Gang? ¡Roba 2 Phoenix Crossbows de la Phoenix Weapon Store en el sureste de Varrock y tráemelas!',
  },
  'I will get those crossbows!': {
    'pt-BR': 'Eu vou pegar essas bestas!',
    es: '¡Conseguiré esas ballestas!',
  },
  'Can you sneak me into their storeroom?': {
    'pt-BR': 'Você consegue me ajudar a entrar no depósito deles?',
    es: '¿Puedes ayudarme a colarme en su almacén?',
  },
  'Katrine slips you a copied Weapon store key for the Phoenix storeroom.': {
    'pt-BR': 'Katrine passa discretamente uma cópia da Weapon store key para o depósito da Phoenix.',
    es: 'Katrine te desliza una copia de la Weapon store key para el almacén de la Phoenix.',
  },
  'Here is the Black Arm right half of the Shield of Arrav — bring both halves to Curator Haig Halen!': {
    'pt-BR': 'Aqui está a metade direita da Black Arm do Shield of Arrav — leve ambas as metades para Curator Haig Halen!',
    es: 'Aquí tienes la mitad derecha de la Black Arm del Shield of Arrav — ¡lleva ambas mitades a Curator Haig Halen!',
  },
  'The Black Arm Gang watches these streets.': {
    'pt-BR': 'A Black Arm Gang vigia estas ruas.',
    es: 'La Black Arm Gang vigila estas calles.',
  },
  'Astonishing!! Both halves of the lost Shield of Arrav!': {
    'pt-BR': 'Extraordinário!! Ambas as metades do perdido Shield of Arrav!',
    es: '¡¡Asombroso!! ¡Ambas mitades del perdido Shield of Arrav!',
  },
  'Let me bind them together and issue you the official Museum Certificate for King Roald!': {
    'pt-BR': 'Deixe-me uni-las e emitir o Certificado oficial do Museu para King Roald!',
    es: '¡Déjame unirlas y emitirte el Certificado oficial del Museo para King Roald!',
  },
  'Curator Haig Halen gives you the Shield of Arrav Certificate! Deliver it to King Roald.': {
    'pt-BR': 'Curator Haig Halen entrega a você o Shield of Arrav Certificate! Entregue-o a King Roald.',
    es: '¡Curator Haig Halen te entrega el Shield of Arrav Certificate! Entrégaselo a King Roald.',
  },
  'Incredible! You recovered one half of the Shield of Arrav!': {
    'pt-BR': 'Incrível! Você recuperou uma metade do Shield of Arrav!',
    es: '¡Increíble! ¡Recuperaste una mitad del Shield of Arrav!',
  },
  'Normally you trade the matching half with a rival gang partner — or I can match it with our museum archive copy so you can present the full Certificate to King Roald!': {
    'pt-BR': 'Normalmente você troca a outra metade com um parceiro da gangue rival — ou posso combiná-la com nossa cópia de arquivo do museu para você entregar o Certificado completo a King Roald!',
    es: 'Normalmente intercambias la otra mitad con un socio de la banda rival — ¡o puedo combinarla con la copia del archivo del museo para que presentes el Certificado completo a King Roald!',
  },
  'Match with archive half & certify for King Roald!': {
    'pt-BR': 'Combinar com a metade do arquivo e certificar para King Roald!',
    es: '¡Combinar con la mitad del archivo y certificar para King Roald!',
  },
  'I will bring the other half myself.': {
    'pt-BR': 'Eu mesmo trarei a outra metade.',
    es: 'Traeré la otra mitad yo mismo.',
  },
  'Curator Haig Halen completes the restoration and hands you the Certificate for King Roald!': {
    'pt-BR': 'Curator Haig Halen conclui a restauração e entrega o Certificado para King Roald!',
    es: '¡Curator Haig Halen completa la restauración y te entrega el Certificado para King Roald!',
  },
  'Welcome to the Varrock Museum! Please do not touch the exhibits.': {
    'pt-BR': 'Bem-vindo ao Varrock Museum! Por favor, não toque nas exposições.',
    es: '¡Bienvenido al Varrock Museum! Por favor, no toques las exhibiciones.',
  },
  "By Saradomin! Curator Haig Halen's seal — the Shield of Arrav has returned to Varrock at last!": {
    'pt-BR': 'Por Saradomin! O selo de Curator Haig Halen — o Shield of Arrav finalmente retornou a Varrock!',
    es: '¡Por Saradomin! El sello de Curator Haig Halen — ¡el Shield of Arrav al fin regresó a Varrock!',
  },
  'Accept this royal reward of 600 gold coins with my eternal gratitude!': {
    'pt-BR': 'Aceite esta recompensa real de 600 moedas de ouro com minha eterna gratidão!',
    es: '¡Acepta esta recompensa real de 600 monedas de oro con mi eterna gratitud!',
  },
  'Greetings, citizen of Varrock! Speak to Reldo in my library if you wish to serve the crown.': {
    'pt-BR': 'Saudações, cidadão de Varrock! Fale com Reldo em minha biblioteca se desejar servir à coroa.',
    es: '¡Saludos, ciudadano de Varrock! Habla con Reldo en mi biblioteca si deseas servir a la corona.',
  },

  // =========================================================================
  // 4. PRINCE ALI RESCUE, BLACK KNIGHTS' FORTRESS & WITCH'S POTION (160–226)
  // =========================================================================
  'Greetings, traveller! Al Kharid faces a terrible crisis: Prince Ali has been kidnapped by Lady Keli and locked in Draynor Jail!': {
    'pt-BR': 'Saudações, viajante! Al Kharid enfrenta uma crise terrível: Prince Ali foi sequestrado por Lady Keli e trancado em Draynor Jail!',
    es: '¡Saludos, viajero! Al Kharid enfrenta una crisis terrible: ¡Prince Ali fue secuestrado por Lady Keli y encerrado en Draynor Jail!',
  },
  'Will you help our spymaster Osman rescue Prince Ali?': {
    'pt-BR': 'Você ajudará nosso mestre espião Osman a resgatar Prince Ali?',
    es: '¿Ayudarás a nuestro maestro espía Osman a rescatar a Prince Ali?',
  },
  'Yes! I will rescue Prince Ali!': {
    'pt-BR': 'Sim! Eu vou resgatar Prince Ali!',
    es: '¡Sí! ¡Rescataré a Prince Ali!',
  },
  'Not right now.': {
    'pt-BR': 'Agora não.',
    es: 'Ahora no.',
  },
  'Quest Started: Prince Ali Rescue! Speak to Osman outside Al Kharid Palace.': {
    'pt-BR': 'Missão Iniciada: Prince Ali Rescue! Fale com Osman do lado de fora do Al Kharid Palace.',
    es: '¡Misión iniciada: Prince Ali Rescue! Habla con Osman afuera del Al Kharid Palace.',
  },
  'Prince Ali arrived safely back in the palace thanks to your brilliant disguise!': {
    'pt-BR': 'Prince Ali voltou são e salvo ao palácio graças ao seu disfarce brilhante!',
    es: '¡Prince Ali regresó sano y salvo al palacio gracias a tu brillante disfraz!',
  },
  'Take 700 gold coins, and I decree you shall NEVER pay the Al Kharid Toll Gate fee again!': {
    'pt-BR': 'Aceite 700 moedas de ouro, e eu decreto que você NUNCA mais pagará a taxa do Al Kharid Toll Gate!',
    es: '¡Toma 700 monedas de oro, y decreto que NUNCA volverás a pagar el peaje del Al Kharid Toll Gate!',
  },
  'Welcome, honoured friend of Al Kharid! Pass our border gate freely forever.': {
    'pt-BR': 'Bem-vindo, honrado amigo de Al Kharid! Atravesse nosso portão de fronteira livremente para sempre.',
    es: '¡Bienvenido, honorable amigo de Al Kharid! Cruza nuestra puerta fronteriza gratis para siempre.',
  },
  "Please hurry — speak to Osman outside the palace to plan Prince Ali's rescue!": {
    'pt-BR': 'Por favor, apresse-se — fale com Osman fora do palácio para planejar o resgate de Prince Ali!',
    es: '¡Por favor date prisa — habla con Osman afuera del palacio para planear el rescate de Prince Ali!',
  },
  'To smuggle Prince Ali past Lady Keli, we need a complete disguise and a copy of her jail key:': {
    'pt-BR': 'Para tirar Prince Ali escondido passando por Lady Keli, precisamos de um disfarce completo e de uma cópia da chave da prisão dela:',
    es: 'Para sacar a Prince Ali a escondidas pasando ante Lady Keli, necesitamos un disfraz completo y una copia de su llave de la prisión:',
  },
  '1. A Blonde Wig (3 Balls of Wool to Ned -> Wig, then dye with Yellow Dye from Aggie).': {
    'pt-BR': '1. Uma Blonde Wig (3 Balls of Wool para Ned -> Wig, depois tinja com Yellow Dye de Aggie).',
    es: '1. Una Blonde Wig (3 Balls of Wool a Ned -> Wig, luego tíñela con Yellow Dye de Aggie).',
  },
  '2. Skin Paste (from Aggie: Ashes + Redberries + Pot of Flour + Bucket of Water) & a Pink Skirt (Thessalia).': {
    'pt-BR': '2. Skin Paste (com Aggie: Ashes + Redberries + Pot of Flour + Bucket of Water) e uma Pink Skirt (Thessalia).',
    es: '2. Skin Paste (con Aggie: Ashes + Redberries + Pot of Flour + Bucket of Water) y una Pink Skirt (Thessalia).',
  },
  "3. Press Soft Clay onto Lady Keli's key at Draynor Jail and bring me the Key Print + 1 Bronze Bar!": {
    'pt-BR': '3. Pressione Soft Clay na chave de Lady Keli em Draynor Jail e traga para mim a Key Print + 1 Bronze Bar!',
    es: '3. ¡Presiona Soft Clay en la llave de Lady Keli en Draynor Jail y tráeme la Key Print + 1 Bronze Bar!',
  },
  'Osman outlined the Prince Ali disguise plan. Collect the items and bring him the Key Print + Bronze Bar!': {
    'pt-BR': 'Osman explicou o plano de disfarce para Prince Ali. Reúna os itens e leve a Key Print + Bronze Bar para ele!',
    es: 'Osman trazó el plan de disfraz de Prince Ali. ¡Reúne los objetos y llévale la Key Print + Bronze Bar!',
  },
  'Masterful! Give me that clay key print and bronze bar...': {
    'pt-BR': 'Magistral! Dê-me esse molde de argila e a barra de bronze...',
    es: '¡Magistral! Dame ese molde de arcilla y la barra de bronce...',
  },
  'Here is a perfect duplicate Bronze Key! Now head to Draynor Jail with 3 Beers for Guard Joe, a Rope for Lady Keli, and the disguise for Prince Ali!': {
    'pt-BR': 'Aqui está uma cópia perfeita da Bronze Key! Agora vá para Draynor Jail com 3 Beers para Guard Joe, uma Rope para Lady Keli e o disfarce para Prince Ali!',
    es: '¡Aquí tienes una copia perfecta de la Bronze Key! Ahora ve a Draynor Jail con 3 Beers para Guard Joe, una Rope para Lady Keli y el disfraz para Prince Ali!',
  },
  'Osman forged the Bronze key! Rescue Prince Ali from Draynor Jail!': {
    'pt-BR': 'Osman forjou a Bronze key! Resgate Prince Ali de Draynor Jail!',
    es: '¡Osman forjó la Bronze key! ¡Rescata a Prince Ali de Draynor Jail!',
  },
  "Bring me Lady Keli's Key Print (made with Soft Clay at Draynor Jail) and 1 Bronze Bar so I can forge the Bronze Key!": {
    'pt-BR': 'Traga-me a Key Print de Lady Keli (feita com Soft Clay em Draynor Jail) e 1 Bronze Bar para eu forjar a Bronze Key!',
    es: '¡Tráeme la Key Print de Lady Keli (hecha con Soft Clay en Draynor Jail) y 1 Bronze Bar para que pueda forjar la Bronze Key!',
  },
  'Lost the duplicate Bronze Key? Here is a spare — go free Prince Ali!': {
    'pt-BR': 'Perdeu a cópia da Bronze Key? Aqui está uma reserva — vá libertar Prince Ali!',
    es: '¿Perdiste la copia de la Bronze Key? Aquí tienes un repuesto — ¡ve a liberar a Prince Ali!',
  },
  'You have the makings of a true spymaster.': {
    'pt-BR': 'Você tem talento para ser um verdadeiro mestre espião.',
    es: 'Tienes madera de un verdadero maestro espía.',
  },
  'Halt! I am Lady Keli, the most feared bandit leader in all Gielinor!': {
    'pt-BR': 'Alto lá! Eu sou Lady Keli, a líder bandida mais temida de toda Gielinor!',
    es: '¡Alto! ¡Soy Lady Keli, la líder bandida más temida de todo Gielinor!',
  },
  'Nobody can break into my jail — I keep the only key right here on my belt!': {
    'pt-BR': 'Ninguém consegue invadir minha prisão — eu guardo a única chave bem aqui no meu cinto!',
    es: 'Nadie puede entrar a mi prisión — ¡llevo la única llave justo aquí en mi cinturón!',
  },
  'Can I admire your famous key up close? (Press Soft Clay)': {
    'pt-BR': 'Posso admirar sua famosa chave de perto? (Pressionar Soft Clay)',
    es: '¿Puedo admirar tu famosa llave de cerca? (Presionar Soft Clay)',
  },
  'I will be going now.': {
    'pt-BR': 'Já estou indo embora.',
    es: 'Ya me retiro.',
  },
  "You need Soft clay (use water on Clay) to make an imprint of Lady Keli's key!": {
    'pt-BR': 'Você precisa de Soft clay (use água em Clay) para fazer um molde da chave de Lady Keli!',
    es: '¡Necesitas Soft clay (usa agua en Clay) para hacer un molde de la llave de Lady Keli!',
  },
  'While flattering Lady Keli, you press her key neatly into the Soft clay! Return to Osman.': {
    'pt-BR': 'Enquanto elogia Lady Keli, você pressiona a chave dela com precisão na Soft clay! Volte para Osman.',
    es: '¡Mientras halagas a Lady Keli, presionas su llave limpiamente en la Soft clay! Vuelve con Osman.',
  },
  "Guard Joe is watching every move you make! You can't touch me while he's sober!": {
    'pt-BR': 'Guard Joe está observando cada movimento seu! Você não pode encostar em mim enquanto ele estiver sóbrio!',
    es: '¡Guard Joe vigila cada movimiento que haces! ¡No puedes tocarme mientras esté sobrio!',
  },
  'Hey! Why is Joe snoring?! What are you doing with that rope?!': {
    'pt-BR': 'Ei! Por que Joe está roncando?! O que você está fazendo com essa corda?!',
    es: '¡Oye! ¡¿Por qué ronca Joe?! ¡¿Qué haces con esa cuerda?!',
  },
  'Tie up Lady Keli with your Rope!': {
    'pt-BR': 'Amarrar Lady Keli com sua Rope!',
    es: '¡Atar a Lady Keli con tu Rope!',
  },
  'Never mind.': {
    'pt-BR': 'Deixa pra lá.',
    es: 'No importa.',
  },
  'You need a Rope (bought from Ned in Draynor Village) to tie up Lady Keli!': {
    'pt-BR': 'Você precisa de uma Rope (comprada com Ned em Draynor Village) para amarrar Lady Keli!',
    es: '¡Necesitas una Rope (comprada a Ned en Draynor Village) para atar a Lady Keli!',
  },
  "You swiftly tie up Lady Keli and stuff her in the cupboard! Unlock Prince Ali's cell now!": {
    'pt-BR': 'Você amarra Lady Keli rapidamente e a tranca no armário! Destranque a cela de Prince Ali agora!',
    es: '¡Atas rápidamente a Lady Keli y la metes en el armario! ¡Abre la celda de Prince Ali ahora!',
  },
  'Move along before I have my mercenaries toss you in the sea!': {
    'pt-BR': 'Circulando antes que eu mande meus mercenários jogarem você no mar!',
    es: '¡Circula antes de que haga que mis mercenarios te arrojen al mar!',
  },
  "*Yawn* Guard duty is thirsty work... I'd do anything for three cold Beers right now.": {
    'pt-BR': '*Bocejo* Ficar de guarda dá muita sede... Eu faria qualquer coisa por três Beers geladas agora.',
    es: '*Bostezo* Hacer guardia da mucha sed... Haría cualquier cosa por tres Beers frías ahora mismo.',
  },
  'Give Guard Joe 3 Beers!': {
    'pt-BR': 'Dar 3 Beers para Guard Joe!',
    es: '¡Dar 3 Beers a Guard Joe!',
  },
  'Stay alert, Joe.': {
    'pt-BR': 'Fique alerta, Joe.',
    es: 'Mantente alerta, Joe.',
  },
  'You need 3 Beers to get Guard Joe drunk.': {
    'pt-BR': 'Você precisa de 3 Beers para embebedar Guard Joe.',
    es: 'Necesitas 3 Beers para emborrachar a Guard Joe.',
  },
  'Guard Joe chugs all three beers and nods off snoring! Now tie up Lady Keli with a Rope!': {
    'pt-BR': 'Guard Joe vira as três cervejas de uma vez e cai roncando! Agora amarre Lady Keli com uma Rope!',
    es: '¡Guard Joe se bebe las tres cervezas de golpe y cae roncando! ¡Ahora ata a Lady Keli con una Rope!',
  },
  '*Hic!* Everything is... *zzz*... totally fine...': {
    'pt-BR': '*Hic!* Está tudo... *zzz*... perfeitamente bem...',
    es: '*¡Hip!* Todo está... *zzz*... totalmente bien...',
  },
  'Move along, citizen.': {
    'pt-BR': 'Circulando, cidadão.',
    es: 'Circula, ciudadano.',
  },
  'Psst! Get Guard Joe drunk with 3 Beers and tie up Lady Keli with a Rope before freeing me!': {
    'pt-BR': 'Psiu! Embebede Guard Joe com 3 Beers e amarre Lady Keli com uma Rope antes de me libertar!',
    es: '¡Psst! ¡Emborracha a Guard Joe con 3 Beers y ata a Lady Keli con una Rope antes de liberarme!',
  },
  'You brought the Bronze Key, Blonde Wig, Skin Paste, and Pink Skirt!': {
    'pt-BR': 'Você trouxe a Bronze Key, Blonde Wig, Skin Paste e Pink Skirt!',
    es: '¡Trajiste la Bronze Key, Blonde Wig, Skin Paste y Pink Skirt!',
  },
  'I will slip out disguised as Lady Keli — meet Chancellor Hassan in Al Kharid Palace for your reward!': {
    'pt-BR': 'Vou escapar disfarçado de Lady Keli — encontre Chancellor Hassan no Al Kharid Palace para receber sua recompensa!',
    es: 'Escaparé disfrazado de Lady Keli — ¡reúnete con Chancellor Hassan en el Al Kharid Palace para reclamar tu recompensa!',
  },
  'Prince Ali dons the disguise and escapes to Al Kharid! Return to Chancellor Hassan!': {
    'pt-BR': 'Prince Ali veste o disfarce e foge para Al Kharid! Volte para Chancellor Hassan!',
    es: '¡Prince Ali se pone el disfraz y escapa hacia Al Kharid! ¡Regresa con Chancellor Hassan!',
  },
  'Thank you again for my freedom, brave adventurer!': {
    'pt-BR': 'Obrigado novamente pela minha liberdade, bravo aventureiro!',
    es: '¡Gracias de nuevo por mi libertad, valiente aventurero!',
  },
  'Greetings, adventurer! I have an urgent secret mission, but I only trust proven heroes with at least 12 Quest Points.': {
    'pt-BR': 'Saudações, aventureiro! Tenho uma missão secreta urgente, mas só confio em heróis comprovados com pelo menos 12 Quest Points.',
    es: '¡Saludos, aventurero! Tengo una misión secreta urgente, pero solo confío en héroes probados con al menos 12 Quest Points.',
  },
  'Ah, a proven hero! Our spies report the Black Knights have brewed a terrifying secret weapon inside their fortress north of Ice Mountain.': {
    'pt-BR': 'Ah, um herói comprovado! Nossos espiões relatam que os Black Knights prepararam uma arma secreta aterrorizante dentro de sua fortaleza ao norte de Ice Mountain.',
    es: '¡Ah, un héroe probado! Nuestros espías informan que los Black Knights han preparado un arma secreta aterradora dentro de su fortaleza al norte de Ice Mountain.',
  },
  "Will you infiltrate the Black Knights' Fortress disguised in a Bronze Med Helm and Iron Chainbody and sabotage their weapon?": {
    'pt-BR': "Você vai se infiltrar na Black Knights' Fortress disfarçado com um Bronze Med Helm e uma Iron Chainbody e sabotar a arma deles?",
    es: "¿Te infiltrarás en la Black Knights' Fortress disfrazado con un Bronze Med Helm y una Iron Chainbody para sabotear su arma?",
  },
  'I accept this mission for Falador!': {
    'pt-BR': 'Aceito esta missão por Falador!',
    es: '¡Acepto esta misión por Falador!',
  },
  "Quest Started: Black Knights' Fortress! Equip a Bronze med helm + Iron chainbody and bring a regular Cabbage!": {
    'pt-BR': "Missão Iniciada: Black Knights' Fortress! Equipe um Bronze med helm + Iron chainbody e leve um Cabbage comum!",
    es: "¡Misión iniciada: Black Knights' Fortress! ¡Equipa un Bronze med helm + Iron chainbody y lleva un Cabbage normal!",
  },
  "Magnificent work! Dropping a regular Cabbage into the Witch's invincibility potion ruined the Black Knights' entire plot!": {
    'pt-BR': 'Trabalho magnífico! Jogar um Cabbage comum na poção de invencibilidade da bruxa arruinou todo o plano dos Black Knights!',
    es: '¡Trabajo magnífico! ¡Arrojar un Cabbage normal en la poción de invencibilidad de la bruja arruinó todo el plan de los Black Knights!',
  },
  'Accept 2,500 gold coins from the treasury of the White Knights!': {
    'pt-BR': 'Aceite 2.500 moedas de ouro do tesouro dos White Knights!',
    es: '¡Acepta 2.500 monedas de oro de la tesorería de los White Knights!',
  },
  'Falador owes you a great debt, hero of the White Knights!': {
    'pt-BR': 'Falador lhe deve uma grande dívida, herói dos White Knights!',
    es: '¡Falador tiene una gran deuda contigo, héroe de los White Knights!',
  },
  "Wear a Bronze med helm and Iron chainbody to slip into the Black Knights' Fortress north of Ice Mountain.": {
    'pt-BR': "Vista um Bronze med helm e uma Iron chainbody para entrar na Black Knights' Fortress ao norte de Ice Mountain.",
    es: "Ponte un Bronze med helm y una Iron chainbody para entrar en la Black Knights' Fortress al norte de Ice Mountain.",
  },
  'Listen at the secret grill, then drop a normal Cabbage (NOT from Draynor Manor!) into their cauldron!': {
    'pt-BR': 'Escute pela grade secreta e depois jogue um Cabbage normal (NÃO o de Draynor Manor!) no caldeirão deles!',
    es: '¡Escucha por la rejilla secreta y luego arroja un Cabbage normal (NO el de Draynor Manor!) dentro de su caldero!',
  },
  'Heh heh... What could you want with an old witch like me?': {
    'pt-BR': 'Hehe... O que você poderia querer com uma velha bruxa como eu?',
    es: 'Jeje... ¿Qué podrías querer con una vieja bruja como yo?',
  },
  'Wait — I sense latent magical power within you! Help me brew my dark potion and I shall awaken it!': {
    'pt-BR': 'Espere — sinto um poder mágico latente em você! Ajude-me a preparar minha poção sombria e eu o despertarei!',
    es: '¡Espera — siento un poder mágico latente en ti! ¡Ayúdame a preparar mi poción oscura y lo despertaré!',
  },
  'Yes! I am in search of a quest.': {
    'pt-BR': 'Sim! Estou em busca de uma missão.',
    es: '¡Sí! Estoy en busca de una misión.',
  },
  'No thanks, I prefer normal magic.': {
    'pt-BR': 'Não, obrigado, prefiro magia normal.',
    es: 'No gracias, prefiero la magia normal.',
  },
  "Quest Started: Witch's Potion! Bring Hetty: Burnt meat, Eye of newt (Betty), an Onion, and a Rat's tail!": {
    'pt-BR': "Missão Iniciada: Witch's Potion! Traga para Hetty: Burnt meat, Eye of newt (Betty), uma Onion e uma Rat's tail!",
    es: "¡Misión iniciada: Witch's Potion! ¡Lleva a Hetty: Burnt meat, Eye of newt (Betty), una Onion y una Rat's tail!",
  },
  "Splendid! Burnt meat, Eye of newt, Onion, and a Rat's tail! *Hetty tosses them into her bubbling cauldron.*": {
    'pt-BR': "Esplêndido! Burnt meat, Eye of newt, Onion e Rat's tail! *Hetty joga tudo em seu caldeirão borbulhante.*",
    es: "¡Espléndido! Burnt meat, Eye of newt, Onion y Rat's tail! *Hetty los arroja en su caldero burbujeante.*",
  },
  'Now drink from my cauldron to complete the ritual!': {
    'pt-BR': 'Agora beba do meu caldeirão para completar o ritual!',
    es: '¡Ahora bebe de mi caldero para completar el ritual!',
  },
  "Hetty's potion is ready! Drink from Hetty's cauldron to finish Witch's Potion!": {
    'pt-BR': "A poção de Hetty está pronta! Beba do caldeirão de Hetty para concluir Witch's Potion!",
    es: "¡La poción de Hetty está lista! ¡Bebe del caldero de Hetty para terminar Witch's Potion!",
  },
  'Go on — drink from my cauldron! (Or click here to sip it right now.)': {
    'pt-BR': 'Vá em frente — beba do meu caldeirão! (Ou clique aqui para provar agora mesmo.)',
    es: '¡Adelante — bebe de mi caldero! (O haz clic aquí para beberla ahora mismo.)',
  },
  "Drink from Hetty's Cauldron": {
    'pt-BR': 'Beber do caldeirão de Hetty',
    es: 'Beber del caldero de Hetty',
  },
  'Wait a moment.': {
    'pt-BR': 'Espere um momento.',
    es: 'Espera un momento.',
  },
  'Heh heh... How goes your magical journey, apprentice?': {
    'pt-BR': 'Hehe... Como vai sua jornada mágica, aprendiz?',
    es: 'Jeje... ¿Cómo va tu viaje mágico, aprendiz?',
  },

  // =========================================================================
  // 5. THE KNIGHT'S SWORD, PIRATE'S TREASURE & MISTHALIN MYSTERY (227–298)
  // =========================================================================
  "Oh no! I am in terrible trouble — I lost Sir Vyvin's treasured family heirloom sword!": {
    'pt-BR': 'Ah, não! Estou em apuros terríveis — perdi a preciosa espada de herança familiar de Sir Vyvin!',
    es: '¡Oh no! Estoy en un problema terrible — ¡perdí la preciada espada reliquia familiar de Sir Vyvin!',
  },
  'Only an Imcando Dwarf knows how to forge a replacement. Will you help me find one?': {
    'pt-BR': 'Apenas um Imcando Dwarf sabe forjar uma substituta. Você me ajuda a encontrar um?',
    es: 'Solo un Imcando Dwarf sabe forjar un reemplazo. ¿Me ayudarás a encontrar uno?',
  },
  "Don't worry, I will find a replacement sword!": {
    'pt-BR': 'Não se preocupe, eu vou encontrar uma espada substituta!',
    es: '¡No te preocupes, encontraré una espada de reemplazo!',
  },
  'Sorry, I am busy.': {
    'pt-BR': 'Desculpe, estou ocupado.',
    es: 'Lo siento, estoy ocupado.',
  },
  "Quest Started: The Knight's Sword! Ask Reldo in Varrock Library about Imcando Dwarves.": {
    'pt-BR': "Missão Iniciada: The Knight's Sword! Pergunte a Reldo na Varrock Library sobre os Imcando Dwarves.",
    es: "¡Misión iniciada: The Knight's Sword! Pregunta a Reldo en la Varrock Library sobre los Imcando Dwarves.",
  },
  "A genuine Blurite Sword! It looks IDENTICAL to Sir Vyvin's heirloom — you saved my life!": {
    'pt-BR': 'Uma autêntica Blurite Sword! Ela é IDÊNTICA à relíquia de Sir Vyvin — você salvou minha vida!',
    es: '¡Una auténtica Blurite Sword! Es IDÉNTICA a la reliquia de Sir Vyvin — ¡me salvaste la vida!',
  },
  'Let me share everything I learned watching the White Knight smiths!': {
    'pt-BR': 'Deixe-me compartilhar tudo o que aprendi observando os ferreiros dos White Knights!',
    es: '¡Déjame compartir todo lo que aprendí observando a los herreros de los White Knights!',
  },
  'Sir Vyvin never suspected a thing! Thank you again!': {
    'pt-BR': 'Sir Vyvin nunca desconfiou de nada! Muito obrigado novamente!',
    es: '¡Sir Vyvin nunca sospechó nada! ¡Muchas gracias otra vez!',
  },
  'Please hurry — ask Reldo about the Imcando Dwarves, then visit Thurgo on Mudskipper Point!': {
    'pt-BR': 'Por favor, apresse-se — pergunte a Reldo sobre os Imcando Dwarves e depois visite Thurgo em Mudskipper Point!',
    es: '¡Por favor date prisa — pregunta a Reldo sobre los Imcando Dwarves y luego visita a Thurgo en Mudskipper Point!',
  },
  'Ooh! Is that a freshly baked Redberry Pie?! *Munch munch!* Best pie in Asgarnia!': {
    'pt-BR': 'Opa! Isso é uma Redberry Pie recém-assada?! *Nhac nhac!* A melhor torta de Asgarnia!',
    es: '¡Uy! ¡¿Eso es una Redberry Pie recién horneada?! *¡Ñam ñam!* ¡El mejor pastel de Asgarnia!',
  },
  "For a friend who brings Redberry Pie, I'll gladly forge a Faladian Knight's Sword — just bring me a picture of what it looks like!": {
    'pt-BR': "Para um amigo que traz Redberry Pie, forjarei com prazer uma Faladian Knight's Sword — só me traga uma imagem de como ela é!",
    es: "¡Para un amigo que trae Redberry Pie, forjaré con gusto una Faladian Knight's Sword — solo tráeme un retrato de cómo es!",
  },
  "Thurgo loves Redberry pie! Search Sir Vyvin's cupboard on the 2nd floor of White Knights' Castle for a Portrait!": {
    'pt-BR': "Thurgo adora Redberry pie! Vasculhe o armário de Sir Vyvin no 2º andar do White Knights' Castle atrás de um Portrait!",
    es: "¡A Thurgo le encanta la Redberry pie! ¡Registra el armario de Sir Vyvin en el 2.º piso del White Knights' Castle en busca de un Portrait!",
  },
  '*Grumble* Leave me alone... unless you happen to have a delicious Redberry Pie!': {
    'pt-BR': '*Resmungo* Me deixe em paz... a menos que você tenha uma deliciosa Redberry Pie!',
    es: '*Gruñido* Déjame en paz... ¡a menos que tengas una deliciosa Redberry Pie!',
  },
  'Aye! That portrait shows the exact blade! Bring me 1 Blurite Ore (from the Asgarnian Ice Dungeon right north of here) and 2 Iron Bars!': {
    'pt-BR': 'Isso mesmo! Esse retrato mostra a lâmina exata! Traga-me 1 Blurite Ore (da Asgarnian Ice Dungeon logo ao norte daqui) e 2 Iron Bars!',
    es: '¡Sí! ¡Ese retrato muestra la hoja exacta! ¡Tráeme 1 Blurite Ore (de la Asgarnian Ice Dungeon justo al norte de aquí) y 2 Iron Bars!',
  },
  'Thurgo studied the portrait! Bring him 1 Blurite ore (10 Mining, Ice Dungeon) + 2 Iron bars.': {
    'pt-BR': 'Thurgo estudou o retrato! Leve para ele 1 Blurite ore (10 Mining, Ice Dungeon) + 2 Iron bars.',
    es: '¡Thurgo estudió el retrato! Llévale 1 Blurite ore (10 Mining, Ice Dungeon) + 2 Iron bars.',
  },
  "Find a portrait of Sir Vyvin's sword in White Knights' Castle 2F cupboard and bring it to me!": {
    'pt-BR': "Encontre um retrato da espada de Sir Vyvin no armário do 2º andar do White Knights' Castle e traga para mim!",
    es: "¡Encuentra un retrato de la espada de Sir Vyvin en el armario del 2.º piso del White Knights' Castle y tráemelo!",
  },
  '*Clang! Clang! Hiss!* There she is — a gleaming Blurite Sword worthy of the Imcando name!': {
    'pt-BR': '*Clang! Clang! Tssss!* Aí está ela — uma reluzente Blurite Sword digna do nome Imcando!',
    es: '*¡Clang! ¡Clang! ¡Fsss!* ¡Ahí está — una reluciente Blurite Sword digna del nombre Imcando!',
  },
  'Deliver it straight back to that nervous Squire in Falador!': {
    'pt-BR': 'Entregue-a direto para aquele Squire nervoso em Falador!',
    es: '¡Entrégasela directamente a ese nervioso Squire en Falador!',
  },
  'Thurgo forged the Blurite sword! Deliver it to the Squire in Falador Castle Courtyard!': {
    'pt-BR': 'Thurgo forjou a Blurite sword! Entregue-a ao Squire no pátio do Falador Castle!',
    es: '¡Thurgo forjó la Blurite sword! ¡Entrégasela al Squire en el patio del Falador Castle!',
  },
  "Bring me 1 Blurite Ore and 2 Iron Bars and I'll hammer out that sword!": {
    'pt-BR': 'Traga-me 1 Blurite Ore e 2 Iron Bars e eu forjo essa espada na hora!',
    es: '¡Tráeme 1 Blurite Ore y 2 Iron Bars y forjaré esa espada!',
  },
  'Need another Blurite sword? Bring 1 Blurite ore and 2 Iron bars anytime!': {
    'pt-BR': 'Precisa de outra Blurite sword? Traga 1 Blurite ore e 2 Iron bars quando quiser!',
    es: '¿Necesitas otra Blurite sword? ¡Trae 1 Blurite ore y 2 Iron bars cuando quieras!',
  },
  'Nothing beats smithing by the sea... except maybe Redberry Pie!': {
    'pt-BR': 'Nada supera forjar à beira-mar... exceto talvez uma Redberry Pie!',
    es: 'Nada supera herrar junto al mar... ¡excepto tal vez una Redberry Pie!',
  },
  "Arrr, matey! I know where One-Eyed Hector buried his treasure, and I'll share it with ye for one small favour!": {
    'pt-BR': 'Arrr, marujo! Eu sei onde One-Eyed Hector enterrou seu tesouro, e divido com você por um pequeno favor!',
    es: '¡Arrr, marinero! ¡Sé dónde enterró su tesoro One-Eyed Hector, y lo compartiré contigo a cambio de un pequeño favor!',
  },
  'Bring me a bottle of genuine Karamjan Rum from Musa Point — watch out for the Customs Officer!': {
    'pt-BR': 'Traga-me uma garrafa do legítimo Karamjan Rum de Musa Point — cuidado com o Customs Officer!',
    es: '¡Tráeme una botella de auténtico Karamjan Rum de Musa Point — ten cuidado con el Customs Officer!',
  },
  'Arrr! I will fetch ye some Karamjan Rum!': {
    'pt-BR': 'Arrr! Vou buscar um pouco de Karamjan Rum para você!',
    es: '¡Arrr! ¡Te traeré un poco de Karamjan Rum!',
  },
  'No thanks, pirate.': {
    'pt-BR': 'Não, obrigado, pirata.',
    es: 'No gracias, pirata.',
  },
  "Quest Started: Pirate's Treasure! Sail to Karamja, buy Karamjan rum, smuggle it in Luthas's banana crate -> Wydin's backroom!": {
    'pt-BR': "Missão Iniciada: Pirate's Treasure! Navegue até Karamja, compre Karamjan rum e contrabandeie na caixa de bananas de Luthas -> fundos da loja de Wydin!",
    es: "¡Misión iniciada: Pirate's Treasure! ¡Navega a Karamja, compra Karamjan rum y pásalo de contrabando en la caja de bananas de Luthas -> trastienda de Wydin!",
  },
  "Blimey! Real Karamjan Rum! *Glug glug!* A deal's a deal, matey!": {
    'pt-BR': 'Caramba! Karamjan Rum de verdade! *Glub glub!* Acordo é acordo, marujo!',
    es: '¡Caramba! ¡Auténtico Karamjan Rum! *¡Glug glug!* ¡Trato hecho, marinero!',
  },
  "Take this Chest Key to the upstairs room of the Blue Moon Inn in Varrock and open Hector's chest!": {
    'pt-BR': 'Leve esta Chest Key ao quarto de cima da Blue Moon Inn em Varrock e abra o baú de Hector!',
    es: '¡Lleva esta Chest Key a la habitación superior de la Blue Moon Inn en Varrock y abre el cofre de Hector!',
  },
  "Redbeard Frank gave you the Chest key! Open Hector's chest upstairs in the Blue Moon Inn.": {
    'pt-BR': 'Redbeard Frank entregou a você a Chest key! Abra o baú de Hector no andar de cima da Blue Moon Inn.',
    es: '¡Redbeard Frank te dio la Chest key! Abre el cofre de Hector arriba en la Blue Moon Inn.',
  },
  "Lost me Chest Key, did ye? Here's another — upstairs at the Blue Moon Inn!": {
    'pt-BR': 'Perdeu minha Chest Key, foi? Aqui vai outra — no andar de cima da Blue Moon Inn!',
    es: '¿Perdiste mi Chest Key? Aquí tienes otra — ¡arriba en la Blue Moon Inn!',
  },
  "Good on ye for findin' Hector's gold, matey!": {
    'pt-BR': 'Mandou bem achando o ouro de Hector, marujo!',
    es: '¡Bien hecho al encontrar el oro de Hector, marinero!',
  },
  'Bring me Karamjan Rum from Musa Point, matey!': {
    'pt-BR': 'Traga-me Karamjan Rum de Musa Point, marujo!',
    es: '¡Tráeme Karamjan Rum de Musa Point, marinero!',
  },
  "All 10 bananas packed neatly! I'll ship this crate straight to Wydin's Food Store in Port Sarim. Here's your 30 gold coins!": {
    'pt-BR': "Todas as 10 bananas bem embaladas! Vou despachar esta caixa direto para a Wydin's Food Store em Port Sarim. Aqui estão suas 30 moedas de ouro!",
    es: "¡Las 10 bananas bien empacadas! Enviaré esta caja directo a Wydin's Food Store en Port Sarim. ¡Aquí tienes tus 30 monedas de oro!",
  },
  "Luthas ships the crate (with your hidden Karamjan rum!) to Wydin's Food Store in Port Sarim!": {
    'pt-BR': "Luthas despacha a caixa (com seu Karamjan rum escondido!) para a Wydin's Food Store em Port Sarim!",
    es: "¡Luthas envía la caja (con tu Karamjan rum escondido!) a Wydin's Food Store en Port Sarim!",
  },
  'Luthas pays you 30 coins for packing the banana crate!': {
    'pt-BR': 'Luthas paga a você 30 moedas por encher a caixa de bananas!',
    es: '¡Luthas te paga 30 monedas por llenar la caja de bananas!',
  },
  '(Psst: You can also Use Karamjan rum on the crate before shipping!)': {
    'pt-BR': '(Psiu: você também pode usar Karamjan rum na caixa antes de despachar!)',
    es: '(Psst: ¡también puedes usar Karamjan rum en la caja antes de enviarla!)',
  },
  'Pack my inventory Bananas into the crate!': {
    'pt-BR': 'Colocar as Bananas do meu inventário na caixa!',
    es: '¡Empacar las Bananas de mi inventario en la caja!',
  },
  'Hide Karamjan Rum inside the banana crate!': {
    'pt-BR': 'Esconder Karamjan Rum dentro da caixa de bananas!',
    es: '¡Esconder Karamjan Rum dentro de la caja de bananas!',
  },
  'Be right back.': {
    'pt-BR': 'Volto já.',
    es: 'Vuelvo enseguida.',
  },
  'Pick Bananas from the plantation trees outside first!': {
    'pt-BR': 'Colha Bananas das árvores da plantação lá fora primeiro!',
    es: '¡Recoge primero Bananas de los árboles de la plantación afuera!',
  },
  "Buy Karamjan rum from Zambo at the Dead Man's Chest bar first!": {
    'pt-BR': "Compre Karamjan rum com Zambo no bar Dead Man's Chest primeiro!",
    es: "¡Compra primero Karamjan rum a Zambo en el bar Dead Man's Chest!",
  },
  "You cleverly stash the Karamjan rum beneath the bananas in Luthas's crate!": {
    'pt-BR': 'Você esconde habilmente o Karamjan rum sob as bananas na caixa de Luthas!',
    es: '¡Escondes hábilmente el Karamjan rum debajo de las bananas en la caja de Luthas!',
  },
  "Welcome to Wydin's Food Store!": {
    'pt-BR': "Bem-vindo à Wydin's Food Store!",
    es: "¡Bienvenido a Wydin's Food Store!",
  },
  'Ah, nice White Apron — you can check the banana crate in my backroom!': {
    'pt-BR': 'Ah, belo White Apron — você pode conferir a caixa de bananas nos fundos da minha loja!',
    es: 'Ah, bonito White Apron — ¡puedes revisar la caja de bananas en mi trastienda!',
  },
  'Looking for a backroom job? Put on a White Apron first!': {
    'pt-BR': 'Procurando trabalho nos fundos? Vista um White Apron primeiro!',
    es: '¿Buscas trabajo en la trastienda? ¡Ponte primero un White Apron!',
  },
  'Search the shipped banana crate for Karamjan Rum!': {
    'pt-BR': 'Vasculhar a caixa de bananas entregue atrás de Karamjan Rum!',
    es: '¡Registrar la caja de bananas enviada en busca de Karamjan Rum!',
  },
  "Browse Wydin's Food Store.": {
    'pt-BR': "Ver o estoque da Wydin's Food Store.",
    es: "Ver la tienda de Wydin's Food Store.",
  },
  'Goodbye.': {
    'pt-BR': 'Até logo.',
    es: 'Adiós.',
  },
  'You pull your smuggled Karamjan rum out of the banana crate! Bring it to Redbeard Frank!': {
    'pt-BR': 'Você retira seu Karamjan rum contrabandeado da caixa de bananas! Leve-o para Redbeard Frank!',
    es: '¡Sacas tu Karamjan rum de contrabando de la caja de bananas! ¡Llévaselo a Redbeard Frank!',
  },
  "Welcome to Wydin's Food Store! Fresh groceries and white aprons!": {
    'pt-BR': "Bem-vindo à Wydin's Food Store! Mantimentos frescos e aventais brancos!",
    es: "¡Bienvenido a Wydin's Food Store! ¡Víveres frescos y delantales blancos!",
  },
  'Yes please, show me your stock.': {
    'pt-BR': 'Sim, por favor, mostre seu estoque.',
    es: 'Sí por favor, muéstrame tu inventario.',
  },
  'Help! Someone locked my boyfriend inside the spooky manor here in Lumbridge Swamp, and a masked killer is stalking the halls!': {
    'pt-BR': 'Socorro! Alguém trancou meu namorado dentro da mansão assombrada aqui em Lumbridge Swamp, e um assassino mascarado está rondando os corredores!',
    es: '¡Ayuda! ¡Alguien encerró a mi novio dentro de la mansión tenebrosa aquí en Lumbridge Swamp, y un asesino enmascarado acecha los pasillos!',
  },
  'Please — take the Manor Key and uncover the truth!': {
    'pt-BR': 'Por favor — pegue a Manor Key e descubra a verdade!',
    es: '¡Por favor — toma la Manor Key y descubre la verdad!',
  },
  'I will solve this mystery and save him!': {
    'pt-BR': 'Vou resolver este mistério e salvá-lo!',
    es: '¡Resolveré este misterio y lo salvaré!',
  },
  'Sounds too spooky for me.': {
    'pt-BR': 'Parece assustador demais para mim.',
    es: 'Suena demasiado tenebroso para mí.',
  },
  'Quest Started: Misthalin Mystery! Inspect the manor clues & solve the D-E-A-D piano puzzle!': {
    'pt-BR': 'Missão Iniciada: Misthalin Mystery! Inspecione as pistas da mansão e resolva o enigma do piano D-E-A-D!',
    es: '¡Misión iniciada: Misthalin Mystery! ¡Inspecciona las pistas de la mansión y resuelve el acertijo del piano D-E-A-D!',
  },
  'You found a sheet of music by the manor piano with four chilling letters: D - E - A - D!': {
    'pt-BR': 'Você encontrou uma partitura perto do piano da mansão com quatro letras arrepiantes: D - E - A - D!',
    es: '¡Encontraste una partitura junto al piano de la mansión con cuatro letras escalofriantes: D - E - A - D!',
  },
  'Play the correct notes on the piano to unlock the secret compartment and grab the Hand Mirror!': {
    'pt-BR': 'Toque as notas corretas no piano para destrancar o compartimento secreto e pegar o Hand Mirror!',
    es: '¡Toca las notas correctas en el piano para abrir el compartimento secreto y tomar el Hand Mirror!',
  },
  'Play notes D - E - A - D on the manor piano!': {
    'pt-BR': 'Tocar as notas D - E - A - D no piano da mansão!',
    es: '¡Tocar las notas D - E - A - D en el piano de la mansión!',
  },
  'Play notes C - A - G - E.': {
    'pt-BR': 'Tocar as notas C - A - G - E.',
    es: 'Tocar las notas C - A - G - E.',
  },
  'I will keep searching.': {
    'pt-BR': 'Vou continuar procurando.',
    es: 'Seguiré buscando.',
  },
  'Click! A hidden compartment pops open — you obtain the Emerald key and Hand mirror! Confront the masked killer!': {
    'pt-BR': 'Clique! Um compartimento oculto se abre — você obtém a Emerald key e o Hand mirror! Confronte o assassino mascarado!',
    es: '¡Clic! Se abre un compartimento oculto — ¡obtienes la Emerald key y el Hand mirror! ¡Enfrenta al asesino enmascarado!',
  },
  'Nothing happens — check the musical clue letters again!': {
    'pt-BR': 'Nada acontece — confira novamente as letras da pista musical!',
    es: 'No pasa nada — ¡revisa de nuevo las letras de la pista musical!',
  },
  "Wait a second... Abigale's cloak matches the masked killer's robes! Suddenly a ruby-powered spell bolts toward you!": {
    'pt-BR': 'Espere um segundo... O manto de Abigale combina com as vestes do assassino mascarado! De repente, um feitiço de rubi dispara em sua direção!',
    es: 'Espera un segundo... ¡La capa de Abigale coincide con las túnicas del asesino enmascarado! ¡De repente, un hechizo de rubí sale disparado hacia ti!',
  },
  "Quick — raise your Hand Mirror to reflect the killer's magic back!": {
    'pt-BR': 'Rápido — erga seu Hand Mirror para refletir a magia do assassino de volta!',
    es: '¡Rápido — levanta tu Hand Mirror para reflejar la magia del asesino de vuelta!',
  },
  'Raise the Hand Mirror to reflect the magic bolt!': {
    'pt-BR': 'Erguer o Hand Mirror para refletir o raio mágico!',
    es: '¡Levantar el Hand Mirror para reflejar el rayo mágico!',
  },
  'Duck and retreat!': {
    'pt-BR': 'Abaixar e recuar!',
    es: '¡Agacharse y retroceder!',
  },
  'Your Hand mirror reflects the dark spell straight back — the killer is defeated! Talk to Abigale to conclude!': {
    'pt-BR': 'Seu Hand mirror reflete o feitiço sombrio de volta — o assassino é derrotado! Fale com Abigale para concluir!',
    es: '¡Tu Hand mirror refleja el hechizo oscuro de vuelta — el asesino es derrotado! ¡Habla con Abigale para concluir!',
  },
  'You dodge out of the way — try reflecting the spell with the Hand mirror!': {
    'pt-BR': 'Você desvia do ataque — tente refletir o feitiço com o Hand mirror!',
    es: 'Esquivas el golpe — ¡intenta reflejar el hechizo con el Hand mirror!',
  },
  'The mystery of the swamp manor is finally solved! Take these precious uncut gems from the manor vault!': {
    'pt-BR': 'O mistério da mansão do pântano foi finalmente resolvido! Pegue estas preciosas gemas brutas do cofre da mansão!',
    es: '¡El misterio de la mansión del pantano por fin está resuelto! ¡Toma estas preciosas gemas sin tallar de la bóveda de la mansión!',
  },
  'The swamp manor is quiet at last.': {
    'pt-BR': 'A mansão do pântano está finalmente em paz.',
    es: 'La mansión del pantano al fin está en calma.',
  },

  // =========================================================================
  // 6. THE CORSAIR CURSE, X MARKS THE SPOT & BELOW ICE MOUNTAIN (299–360)
  // =========================================================================
  'Ahoy, landlubber! My corsair crew fell violently ill after landing at Corsair Cove, and they reckon an ogre cursed us!': {
    'pt-BR': 'Ahoy, marinheiro de água doce! Minha tripulação corsária adoeceu gravemente após desembarcar em Corsair Cove, e acham que um ogro nos amaldiçoou!',
    es: '¡Ahoy, marinero de agua dulce! ¡Mi tripulación corsaria enfermó gravemente tras desembarcar en Corsair Cove, y creen que un ogro nos maldijo!',
  },
  'Will ye sail with me to Corsair Cove and investigate what really happened?': {
    'pt-BR': 'Você navegará comigo até Corsair Cove para investigar o que realmente aconteceu?',
    es: '¿Navegarás conmigo a Corsair Cove para investigar qué pasó realmente?',
  },
  'Aye, Captain! Take me to Corsair Cove!': {
    'pt-BR': 'Sim, Capitão! Leve-me para Corsair Cove!',
    es: '¡Sí, Capitán! ¡Llévame a Corsair Cove!',
  },
  'Just sail me to Corsair Cove.': {
    'pt-BR': 'Apenas me leve de barco até Corsair Cove.',
    es: 'Solo llévame en barco a Corsair Cove.',
  },
  'Quest Started: The Corsair Curse! Question Arsen, Colin, Gnocci & Ithoi in Corsair Cove!': {
    'pt-BR': 'Missão Iniciada: The Corsair Curse! Interrogue Arsen, Colin, Gnocci e Ithoi em Corsair Cove!',
    es: '¡Misión iniciada: The Corsair Curse! ¡Interroga a Arsen, Colin, Gnocci e Ithoi en Corsair Cove!',
  },
  'Captain Tock sails you back to Port Sarim!': {
    'pt-BR': 'Captain Tock leva você de volta a Port Sarim!',
    es: '¡Captain Tock te lleva de vuelta a Port Sarim!',
  },
  'Captain Tock sails you to Corsair Cove!': {
    'pt-BR': 'Captain Tock leva você até Corsair Cove!',
    es: '¡Captain Tock te lleva a Corsair Cove!',
  },
  'So there was NEVER any ogre curse! Ithoi the Navigator poisoned our food supply and faked his own sickness to steal our gold!': {
    'pt-BR': 'Então NUNCA houve maldição de ogro! Ithoi the Navigator envenenou nossa comida e fingiu estar doente para roubar nosso ouro!',
    es: '¡Así que NUNCA hubo una maldición ogra! ¡Ithoi the Navigator envenenó nuestra comida y fingió su enfermedad para robar nuestro oro!',
  },
  'Go confront Ithoi the Navigator in his beachside hut and stop him!': {
    'pt-BR': 'Vá confrontar Ithoi the Navigator em sua cabana na praia e detenha-o!',
    es: '¡Ve a enfrentar a Ithoi the Navigator en su cabaña de la playa y detenlo!',
  },
  'Confront and defeat Ithoi the Navigator in his beachside hut south of Corsair Cove!': {
    'pt-BR': 'Confronte e derrote Ithoi the Navigator em sua cabana na praia ao sul de Corsair Cove!',
    es: '¡Enfrenta y derrota a Ithoi the Navigator en su cabaña junto a la playa al sur de Corsair Cove!',
  },
  'Sail between Port Sarim & Corsair Cove.': {
    'pt-BR': 'Navegar entre Port Sarim e Corsair Cove.',
    es: 'Navegar entre Port Sarim y Corsair Cove.',
  },
  'I will keep investigating.': {
    'pt-BR': 'Vou continuar investigando.',
    es: 'Seguiré investigando.',
  },
  'Ithoi is beaten and my crew is already recovering! The Corsair Cove Resource Dungeon — full of Ogress Warriors & Shamans — is yours to explore anytime!': {
    'pt-BR': 'Ithoi foi derrotado e minha tripulação já está se recuperando! A Corsair Cove Resource Dungeon — repleta de Ogress Warriors e Shamans — é sua para explorar quando quiser!',
    es: '¡Ithoi fue derrotado y mi tripulación ya se está recuperando! ¡La Corsair Cove Resource Dungeon — llena de Ogress Warriors y Shamans — es tuya para explorar cuando quieras!',
  },
  'Ahoy, hero of Corsair Cove! Need a free charter between Corsair Cove and Port Sarim?': {
    'pt-BR': 'Ahoy, herói de Corsair Cove! Precisa de uma viagem grátis entre Corsair Cove e Port Sarim?',
    es: '¡Ahoy, héroe de Corsair Cove! ¿Necesitas un viaje gratis entre Corsair Cove y Port Sarim?',
  },
  'Yes please, set sail!': {
    'pt-BR': 'Sim, por favor, zarpar!',
    es: '¡Sí por favor, a zarpar!',
  },
  "I returned the Ogre artefact days ago, yet the crew is STILL sick — it can't be the artefact!": {
    'pt-BR': 'Devolvi o Ogre artefact há dias, mas a tripulação AINDA está doente — não pode ser o artefato!',
    es: 'Devolví el Ogre artefact hace días, pero la tripulación SIGUE enferma — ¡no puede ser el artefacto!',
  },
  'Through my telescope I saw Ithoi walking around completely healthy and cooking secretly at midnight!': {
    'pt-BR': 'Pelo meu telescópio vi Ithoi andando por aí completamente saudável e cozinhando escondido à meia-noite!',
    es: '¡A través de mi telescopio vi a Ithoi caminando completamente sano y cocinando en secreto a medianoche!',
  },
  "My clockwork doll didn't curse anyone — only the food Ithoi prepared made us sick!": {
    'pt-BR': 'Minha boneca mecânica não amaldiçoou ninguém — apenas a comida que Ithoi preparou nos deixou doentes!',
    es: 'Mi muñeca de cuerda no maldijo a nadie — ¡solo la comida que preparó Ithoi nos enfermó!',
  },
  '*Cough cough!* Ohhh, the ogre curse is dreadful... wait, why is my driftwood fire burning so brightly? Never mind that!': {
    'pt-BR': '*Cof cof!* Ohhh, a maldição do ogro é terrível... espere, por que minha fogueira está tão forte? Esqueça isso!',
    es: '*¡Cof cof!* Ohhh, la maldición ogra es terrible... espera, ¿por qué arde tan fuerte mi fogata? ¡No hagas caso!',
  },
  'Suspicious! Ithoi has plenty of healthy food and fresh driftwood — tell Captain Tock!': {
    'pt-BR': 'Suspeito! Ithoi tem comida saudável de sobra e lenha fresca — conte para Captain Tock!',
    es: '¡Sospechoso! Ithoi tiene comida sana de sobra y leña fresca — ¡cuéntaselo a Captain Tock!',
  },
  "Curse you meddling adventurer! You'll never tell Captain Tock — prepare to face my magic!": {
    'pt-BR': 'Maldito aventureiro intrometido! Você nunca contará a Captain Tock — prepare-se para enfrentar minha magia!',
    es: '¡Maldito aventurero entrometido! Nunca se lo dirás a Captain Tock — ¡prepárate para enfrentar mi magia!',
  },
  'Ithoi the Navigator attacks! Defeat him to lift the Corsair Curse!': {
    'pt-BR': 'Ithoi the Navigator ataca! Derrote-o para acabar com a Corsair Curse!',
    es: '¡Ithoi the Navigator ataca! ¡Derrótalo para levantar la Corsair Curse!',
  },
  '*Glares bitterly from his beach hut.*': {
    'pt-BR': '*Encara com amargura de sua cabana na praia.*',
    es: '*Mira con rencor desde su cabaña en la playa.*',
  },
  "Ahoy there, adventurer! I'm Veos, captain of a ship bound for Great Kourend.": {
    'pt-BR': 'Ahoy, aventureiro! Eu sou Veos, capitão de um navio com destino a Great Kourend.',
    es: '¡Ahoy, aventurero! Soy Veos, capitán de un barco rumbo a Great Kourend.',
  },
  'Before I set sail from Port Sarim, I need someone sharp to follow a four-clue Treasure Scroll across Lumbridge and Draynor. Interested?': {
    'pt-BR': 'Antes de zarpar de Port Sarim, preciso de alguém esperto para seguir um Treasure Scroll de quatro pistas por Lumbridge e Draynor. Interessado?',
    es: 'Antes de zarpar de Port Sarim, necesito a alguien astuto que siga un Treasure Scroll de cuatro pistas por Lumbridge y Draynor. ¿Te interesa?',
  },
  "Sounds like a quick treasure hunt — I'm in!": {
    'pt-BR': 'Parece uma caça ao tesouro rápida — topo!',
    es: 'Suena como una búsqueda del tesoro rápida — ¡me apunto!',
  },
  "Quest Started: X Marks the Spot! Dig with your Spade at: (1) Bob's Axes, (2) Lumbridge Castle Kitchen, (3) Draynor Jail, (4) Draynor Pig Pen!": {
    'pt-BR': "Missão Iniciada: X Marks the Spot! Cave com sua Spade em: (1) Bob's Axes, (2) Cozinha do Lumbridge Castle, (3) Draynor Jail, (4) Chiqueiro de Draynor!",
    es: "¡Misión iniciada: X Marks the Spot! ¡Cava con tu Spade en: (1) Bob's Axes, (2) Cocina del Lumbridge Castle, (3) Draynor Jail, (4) Corral de cerdos de Draynor!",
  },
  'The Ancient Casket! Splendid treasure hunting, friend!': {
    'pt-BR': 'O Ancient Casket! Esplêndida caça ao tesouro, amigo!',
    es: '¡El Ancient Casket! ¡Espléndida búsqueda del tesoro, amigo!',
  },
  'Take 200 coins AND this Antique Lamp worth 300 XP in any skill you choose!': {
    'pt-BR': 'Pegue 200 moedas E esta Antique Lamp que vale 300 XP em qualquer habilidade à sua escolha!',
    es: '¡Toma 200 monedas Y esta Antique Lamp que otorga 300 XP en cualquier habilidad que elijas!',
  },
  "Clue 1: Dig outside Bob's Brilliant Axes in Lumbridge!": {
    'pt-BR': "Pista 1: Cave do lado de fora da Bob's Brilliant Axes em Lumbridge!",
    es: "¡Pista 1: Cava afuera de Bob's Brilliant Axes en Lumbridge!",
  },
  'Clue 2: Dig right outside Lumbridge Castle Kitchen!': {
    'pt-BR': 'Pista 2: Cave bem do lado de fora da cozinha do Lumbridge Castle!',
    es: '¡Pista 2: Cava justo afuera de la cocina del Lumbridge Castle!',
  },
  'Clue 3: Dig south of Draynor Village Jail!': {
    'pt-BR': 'Pista 3: Cave ao sul da Draynor Village Jail!',
    es: '¡Pista 3: Cava al sur de Draynor Village Jail!',
  },
  'Clue 4: Dig inside the Draynor Village Pig Pen to unearth the Ancient Casket!': {
    'pt-BR': 'Pista 4: Cave dentro do chiqueiro de Draynor Village para desenterrar o Ancient Casket!',
    es: '¡Pista 4: Cava dentro del corral de cerdos de Draynor Village para desenterrar el Ancient Casket!',
  },
  'Meet me at Port Sarim Docks (or right here) once you have the Ancient Casket!': {
    'pt-BR': 'Encontre-me em Port Sarim Docks (ou aqui mesmo) assim que estiver com o Ancient Casket!',
    es: '¡Encuéntrame en Port Sarim Docks (o aquí mismo) en cuanto tengas el Ancient Casket!',
  },
  'Fair winds to you, treasure hunter!': {
    'pt-BR': 'Bons ventos para você, caçador de tesouros!',
    es: '¡Buenos vientos para ti, cazador de tesoros!',
  },
  "Hey there! I'm putting together a crew to crack open the lost Ruins of Camdozaal beneath Ice Mountain.": {
    'pt-BR': 'Olá! Estou reunindo uma equipe para abrir as perdidas Ruins of Camdozaal sob Ice Mountain.',
    es: '¡Hola! Estoy reuniendo un equipo para abrir las perdidas Ruins of Camdozaal bajo Ice Mountain.',
  },
  'Perfect! You have the experience I need. Beneath Ice Mountain lies the ancient Imcando city of Camdozaal!': {
    'pt-BR': 'Perfeito! Você tem a experiência de que preciso. Sob Ice Mountain fica a antiga cidade Imcando de Camdozaal!',
    es: '¡Perfecto! Tienes la experiencia que necesito. ¡Bajo Ice Mountain yace la antigua ciudad Imcando de Camdozaal!',
  },
  "Help me recruit my three specialists — Checkal (Barbarian Village), Burntof (Falador Rising Sun), and Marley (Varrock Square) — and we'll crack those doors open!": {
    'pt-BR': 'Ajude-me a recrutar meus três especialistas — Checkal (Barbarian Village), Burntof (Falador Rising Sun) e Marley (Varrock Square) — e abriremos aquelas portas!',
    es: '¡Ayúdame a reclutar a mis tres especialistas — Checkal (Barbarian Village), Burntof (Falador Rising Sun) y Marley (Varrock Square) — y abriremos esas puertas!',
  },
  "Count me in — let's open Camdozaal!": {
    'pt-BR': 'Conte comigo — vamos abrir Camdozaal!',
    es: '¡Cuenta conmigo — abramos Camdozaal!',
  },
  'Quest Started: Below Ice Mountain! Recruit Checkal (Barbarian Village), Burntof (Rising Sun Inn), and Marley (Varrock Square)!': {
    'pt-BR': 'Missão Iniciada: Below Ice Mountain! Recrute Checkal (Barbarian Village), Burntof (Rising Sun Inn) e Marley (Varrock Square)!',
    es: '¡Misión iniciada: Below Ice Mountain! ¡Recluta a Checkal (Barbarian Village), Burntof (Rising Sun Inn) y Marley (Varrock Square)!',
  },
  'Checkal, Burntof, and Marley are all in! The ancient seal beneath Ice Mountain is cracked open — watch out for the Ancient Guardian inside!': {
    'pt-BR': 'Checkal, Burntof e Marley estão todos dentro! O antigo selo sob Ice Mountain foi rompido — cuidado com o Ancient Guardian lá dentro!',
    es: '¡Checkal, Burntof y Marley están dentro! El antiguo sello bajo Ice Mountain se ha abierto — ¡cuidado con el Ancient Guardian adentro!',
  },
  'The Ancient Guardian awakens! Defeat it to claim the Ruins of Camdozaal!': {
    'pt-BR': 'O Ancient Guardian desperta! Derrote-o para conquistar as Ruins of Camdozaal!',
    es: '¡El Ancient Guardian despierta! ¡Derrótalo para reclamar las Ruins of Camdozaal!',
  },
  'Ready to face the Ancient Guardian and unlock the Ruins of Camdozaal?': {
    'pt-BR': 'Pronto para enfrentar o Ancient Guardian e desbloquear as Ruins of Camdozaal?',
    es: '¿Listo para enfrentar al Ancient Guardian y desbloquear las Ruins of Camdozaal?',
  },
  'Summon & fight the Ancient Guardian!': {
    'pt-BR': 'Invocar e enfrentar o Ancient Guardian!',
    es: '¡Invocar y luchar contra el Ancient Guardian!',
  },
  'Let me prepare first.': {
    'pt-BR': 'Deixe-me preparar primeiro.',
    es: 'Déjame prepararme primero.',
  },
  'The Ancient Guardian is down and the Ruins of Camdozaal are open to all!': {
    'pt-BR': 'O Ancient Guardian caiu e as Ruins of Camdozaal estão abertas para todos!',
    es: '¡El Ancient Guardian cayó y las Ruins of Camdozaal están abiertas para todos!',
  },
  "Enjoy Barronite mining, Sacred Altar fishing, Chaos Golems, 2,000 coins, AND Checkal's Flex emote!": {
    'pt-BR': 'Aproveite a mineração de Barronite, a pesca no Sacred Altar, Chaos Golems, 2.000 moedas E o emote Flex de Checkal!',
    es: '¡Disfruta la minería de Barronite, la pesca en el Sacred Altar, Chaos Golems, 2.000 monedas Y el gesto Flex de Checkal!',
  },
  'Explore Camdozaal! Gather Barronite shards and forge a legendary Barronite mace!': {
    'pt-BR': 'Explore Camdozaal! Colete Barronite shards e forje uma lendária Barronite mace!',
    es: '¡Explora Camdozaal! ¡Reúne Barronite shards y forja una legendaria Barronite mace!',
  },
  "Hoo-hah! Willow wants the muscle? Show me you've got the strength (10+ Strength or flex your resolve) and I'm in!": {
    'pt-BR': 'Hoo-hah! Willow quer músculos? Mostre que você tem força (10+ Strength ou exiba sua determinação) e eu topo!',
    es: '¡Hoo-hah! ¿Willow quiere músculo? ¡Demuéstrame que tienes fuerza (10+ Strength o muestra tu determinación) y me apunto!',
  },
  'Flex your muscles and recruit Checkal!': {
    'pt-BR': 'Exibir seus músculos e recrutar Checkal!',
    es: '¡Exhibir tus músculos y reclutar a Checkal!',
  },
  "Checkal is impressed and agrees to join Willow's Camdozaal crew!": {
    'pt-BR': 'Checkal fica impressionado e concorda em se juntar à equipe de Camdozaal de Willow!',
    es: '¡Checkal queda impresionado y acepta unirse al equipo de Camdozaal de Willow!',
  },
  'Keep flexing, friend!': {
    'pt-BR': 'Continue firme, amigo!',
    es: '¡Sigue entrenando, amigo!',
  },
  '*Burp!* Willow wants me to crack a dwarven lock? Buy me a Beer or Asgarnian Ale and beat me at Rock-Paper-Scissors!': {
    'pt-BR': '*Arroto!* Willow quer que eu arrombe uma fechadura anã? Pague uma Beer ou Asgarnian Ale para mim e me vença em Pedra-Papel-Tesoura!',
    es: '*¡Eructo!* ¿Willow quiere que abra una cerradura enana? ¡Invítame a una Beer o Asgarnian Ale y gáname en Piedra, Papel o Tijera!',
  },
  'Buy Burntof a drink & challenge him!': {
    'pt-BR': 'Pagar uma bebida para Burntof e desafiá-lo!',
    es: '¡Invitar a Burntof a una bebida y desafiarlo!',
  },
  'Bring Burntof a Beer or Asgarnian ale from the Rising Sun Inn bar!': {
    'pt-BR': 'Traga para Burntof uma Beer ou Asgarnian ale do balcão da Rising Sun Inn!',
    es: '¡Lleva a Burntof una Beer o Asgarnian ale de la barra de la Rising Sun Inn!',
  },
  "Burntof downs the drink, loses Rock-Paper-Scissors, and joins Willow's crew!": {
    'pt-BR': 'Burntof vira a bebida, perde no Pedra-Papel-Tesoura e entra na equipe de Willow!',
    es: '¡Burntof se bebe el trago, pierde en Piedra, Papel o Tijera y se une al equipo de Willow!',
  },
  'Best ale in Falador right here!': {
    'pt-BR': 'A melhor cerveja de Falador está bem aqui!',
    es: '¡La mejor cerveza de Falador está justo aquí!',
  },
  "I'm starving! Bring me a Cooked meat or Steak sandwich and I'll gladly help Willow open Camdozaal!": {
    'pt-BR': 'Estou morrendo de fome! Traga-me uma Cooked meat ou Steak sandwich e terei prazer em ajudar Willow a abrir Camdozaal!',
    es: '¡Me muero de hambre! ¡Tráeme una Cooked meat o Steak sandwich y con gusto ayudaré a Willow a abrir Camdozaal!',
  },
  'Give Marley Cooked meat / Steak sandwich!': {
    'pt-BR': 'Dar Cooked meat / Steak sandwich para Marley!',
    es: '¡Dar Cooked meat / Steak sandwich a Marley!',
  },
  'Bring Marley a Cooked meat or Steak sandwich!': {
    'pt-BR': 'Traga para Marley uma Cooked meat ou Steak sandwich!',
    es: '¡Lleva a Marley una Cooked meat o Steak sandwich!',
  },
  "Marley gobbles down the meal and agrees to join Willow's Camdozaal crew!": {
    'pt-BR': 'Marley devora a refeição e concorda em se juntar à equipe de Camdozaal de Willow!',
    es: '¡Marley devora la comida y acepta unirse al equipo de Camdozaal de Willow!',
  },
  'Always hungry in Varrock Square!': {
    'pt-BR': 'Sempre com fome em Varrock Square!',
    es: '¡Siempre con hambre en Varrock Square!',
  },

  // =========================================================================
  // 7. AGGIE, WYSON, TUTORS, DIANGO, SERVICES & WORLD OBJECTS (361–510)
  // =========================================================================
  'What can an old Draynor witch brew for you today?': {
    'pt-BR': 'O que uma velha bruxa de Draynor pode preparar para você hoje?',
    es: '¿Qué puede preparar hoy una vieja bruja de Draynor para ti?',
  },
  'Bring me 5 coins + 3 Redberries (Red), 2 Onions (Yellow), or 2 Woad leaves (Blue) — or Ashes + Redberries + Flour + Water for Skin Paste!': {
    'pt-BR': 'Traga-me 5 moedas + 3 Redberries (Vermelho), 2 Onions (Amarelo) ou 2 Woad leaves (Azul) — ou Ashes + Redberries + Flour + Water para Skin Paste!',
    es: '¡Tráeme 5 monedas + 3 Redberries (Rojo), 2 Onions (Amarillo) o 2 Woad leaves (Azul) — o Ashes + Redberries + Flour + Water para Skin Paste!',
  },
  'Brew Red Dye (3 Redberries + 5 gp)': {
    'pt-BR': 'Preparar Red Dye (3 Redberries + 5 gp)',
    es: 'Preparar Red Dye (3 Redberries + 5 gp)',
  },
  'Brew Yellow Dye (2 Onions + 5 gp)': {
    'pt-BR': 'Preparar Yellow Dye (2 Onions + 5 gp)',
    es: 'Preparar Yellow Dye (2 Onions + 5 gp)',
  },
  'Brew Blue Dye (2 Woad leaves + 5 gp)': {
    'pt-BR': 'Preparar Blue Dye (2 Woad leaves + 5 gp)',
    es: 'Preparar Blue Dye (2 Woad leaves + 5 gp)',
  },
  'Brew Skin Paste (Prince Ali Rescue)': {
    'pt-BR': 'Preparar Skin Paste (Prince Ali Rescue)',
    es: 'Preparar Skin Paste (Prince Ali Rescue)',
  },
  'Aggie needs 3 Redberries (SE Varrock bushes) and 5 coins to brew Red dye.': {
    'pt-BR': 'Aggie precisa de 3 Redberries (arbustos a sudeste de Varrock) e 5 moedas para preparar Red dye.',
    es: 'Aggie necesita 3 Redberries (arbustos al sureste de Varrock) y 5 monedas para preparar Red dye.',
  },
  'Aggie brews a bottle of vibrant Red dye!': {
    'pt-BR': 'Aggie prepara um frasco de vibrante Red dye!',
    es: '¡Aggie prepara un frasco de vibrante Red dye!',
  },
  "Aggie needs 2 Onions (Fred's Farm / Rimmington) and 5 coins to brew Yellow dye.": {
    'pt-BR': "Aggie precisa de 2 Onions (Fred's Farm / Rimmington) e 5 moedas para preparar Yellow dye.",
    es: "Aggie necesita 2 Onions (Fred's Farm / Rimmington) y 5 monedas para preparar Yellow dye.",
  },
  'Aggie brews a bottle of bright Yellow dye!': {
    'pt-BR': 'Aggie prepara um frasco de brilhante Yellow dye!',
    es: '¡Aggie prepara un frasco de brillante Yellow dye!',
  },
  'Aggie needs 2 Woad leaves (from Wyson in Falador Park) and 5 coins to brew Blue dye.': {
    'pt-BR': 'Aggie precisa de 2 Woad leaves (com Wyson em Falador Park) e 5 moedas para preparar Blue dye.',
    es: 'Aggie necesita 2 Woad leaves (de Wyson en Falador Park) y 5 monedas para preparar Blue dye.',
  },
  'Aggie brews a bottle of royal Blue dye!': {
    'pt-BR': 'Aggie prepara um frasco de intenso Blue dye!',
    es: '¡Aggie prepara un frasco de intenso Blue dye!',
  },
  'Aggie needs Ashes, Redberries, a Pot of flour, and a Bucket of water to make Skin paste.': {
    'pt-BR': 'Aggie precisa de Ashes, Redberries, um Pot of flour e um Bucket of water para fazer Skin paste.',
    es: 'Aggie necesita Ashes, Redberries, un Pot of flour y un Bucket of water para hacer Skin paste.',
  },
  'Aggie mixes the ingredients into a jar of Skin paste!': {
    'pt-BR': 'Aggie mistura os ingredientes em um pote de Skin paste!',
    es: '¡Aggie mezcla los ingredientes en un frasco de Skin paste!',
  },
  "Lovely day in Falador Park! Looking for Woad leaves for Aggie's Blue dye? Offer me 20 coins for 2 leaves!": {
    'pt-BR': 'Lindo dia em Falador Park! Procurando Woad leaves para o Blue dye de Aggie? Ofereça-me 20 moedas por 2 folhas!',
    es: '¡Hermoso día en Falador Park! ¿Buscas Woad leaves para el Blue dye de Aggie? ¡Ofréceme 20 monedas por 2 hojas!',
  },
  'Pay 20 coins for 2 Woad leaves!': {
    'pt-BR': 'Pagar 20 moedas por 2 Woad leaves!',
    es: '¡Pagar 20 monedas por 2 Woad leaves!',
  },
  'You need 20 coins for 2 Woad leaves.': {
    'pt-BR': 'Você precisa de 20 moedas por 2 Woad leaves.',
    es: 'Necesitas 20 monedas por 2 Woad leaves.',
  },
  'Wyson hands you 2 fresh Woad leaves!': {
    'pt-BR': 'Wyson entrega a você 2 Woad leaves frescas!',
    es: '¡Wyson te entrega 2 Woad leaves frescas!',
  },
  'Greetings! I am Harlan, the Melee Combat Tutor. Need a free Training sword and shield?': {
    'pt-BR': 'Saudações! Eu sou Harlan, o Tutor de Combate Corpo a Corpo. Precisa de uma Training sword e um Training shield grátis?',
    es: '¡Saludos! Soy Harlan, el Tutor de Combate Cuerpo a Cuerpo. ¿Necesitas una Training sword y un Training shield gratis?',
  },
  'Yes please, give me training gear!': {
    'pt-BR': 'Sim, por favor, me dê o equipamento de treino!',
    es: '¡Sí por favor, dame el equipo de entrenamiento!',
  },
  'You already own a Training sword and Training shield.': {
    'pt-BR': 'Você já possui uma Training sword e um Training shield.',
    es: 'Ya tienes una Training sword y un Training shield.',
  },
  'Harlan equips you with a Training sword and Training shield!': {
    'pt-BR': 'Harlan entrega a você uma Training sword e um Training shield!',
    es: '¡Harlan te entrega una Training sword y un Training shield!',
  },
  'Hello! I am Nemarti, the Ranged Combat Tutor. Need a free Training bow and 25 arrows?': {
    'pt-BR': 'Olá! Eu sou Nemarti, a Tutora de Combate à Distância. Precisa de um Training bow grátis e 25 flechas?',
    es: '¡Hola! Soy Nemarti, la Tutora de Combate a Distancia. ¿Necesitas un Training bow gratis y 25 flechas?',
  },
  'Yes please, I need arrows!': {
    'pt-BR': 'Sim, por favor, preciso de flechas!',
    es: '¡Sí por favor, necesito flechas!',
  },
  'You can only claim free Training arrows once every 30 minutes.': {
    'pt-BR': 'Você só pode pegar Training arrows grátis uma vez a cada 30 minutos.',
    es: 'Solo puedes reclamar Training arrows gratis una vez cada 30 minutos.',
  },
  'You already have Training arrows in your possession.': {
    'pt-BR': 'Você já possui Training arrows com você.',
    es: 'Ya tienes Training arrows contigo.',
  },
  'Nemarti gives you a Training bow and 25 Training arrows!': {
    'pt-BR': 'Nemarti entrega a você um Training bow e 25 Training arrows!',
    es: '¡Nemarti te entrega un Training bow y 25 Training arrows!',
  },
  'Greetings! I am Mikasi, the Magic Combat Tutor. Running low on starter runes?': {
    'pt-BR': 'Saudações! Eu sou Mikasi, o Tutor de Combate Mágico. Ficando sem runas iniciais?',
    es: '¡Saludos! Soy Mikasi, el Tutor de Combate Mágico. ¿Te estás quedando sin runas iniciales?',
  },
  'Claim 30 Air runes & 30 Mind runes!': {
    'pt-BR': 'Pegar 30 Air runes e 30 Mind runes!',
    es: '¡Reclamar 30 Air runes y 30 Mind runes!',
  },
  'Mikasi can only give you free Air and Mind runes once every 30 minutes.': {
    'pt-BR': 'Mikasi só pode dar Air runes e Mind runes grátis uma vez a cada 30 minutos.',
    es: 'Mikasi solo puede darte Air runes y Mind runes gratis una vez cada 30 minutos.',
  },
  'Mikasi only gives free starter runes when you have no Air or Mind runes.': {
    'pt-BR': 'Mikasi só entrega runas iniciais grátis quando você não tem nenhuma Air rune nem Mind rune.',
    es: 'Mikasi solo da runas iniciales gratis cuando no tienes ninguna Air rune ni Mind rune.',
  },
  'Mikasi hands you 30 Air runes and 30 Mind runes!': {
    'pt-BR': 'Mikasi entrega a você 30 Air runes e 30 Mind runes!',
    es: '¡Mikasi te entrega 30 Air runes y 30 Mind runes!',
  },
  "Howdy! Welcome to Diango's Toy Store in Draynor Market!": {
    'pt-BR': "Olá! Bem-vindo à Diango's Toy Store em Draynor Market!",
    es: "¡Hola! ¡Bienvenido a Diango's Toy Store en Draynor Market!",
  },
  "Pick up a Chronicle (300 gp) and Teleport cards (150 gp) for instant teleports south of the Champions' Guild!": {
    'pt-BR': "Pegue um Chronicle (300 gp) e Teleport cards (150 gp) para teleportes instantâneos ao sul da Champions' Guild!",
    es: "¡Consigue un Chronicle (300 gp) y Teleport cards (150 gp) para teletransportes instantáneos al sur de la Champions' Guild!",
  },
  "Open Diango's Toy Store!": {
    'pt-BR': "Abrir Diango's Toy Store!",
    es: "¡Abrir Diango's Toy Store!",
  },
  "G'day! I'm Barfy Bill — master of the River Lum canoes!": {
    'pt-BR': 'Bom dia! Eu sou Barfy Bill — mestre das canoas do River Lum!',
    es: '¡Buen día! Soy Barfy Bill — ¡maestro de las canoas del River Lum!',
  },
  "Chop any Canoe Tree along Lumbridge, Champions' Guild, Barbarian Village, or Edgeville (12/27/42/57 Woodcutting)!": {
    'pt-BR': "Corte qualquer Canoe Tree em Lumbridge, Champions' Guild, Barbarian Village ou Edgeville (12/27/42/57 Woodcutting)!",
    es: "¡Tala cualquier Canoe Tree en Lumbridge, Champions' Guild, Barbarian Village o Edgeville (12/27/42/57 Woodcutting)!",
  },
  'Build a Canoe right here at Lumbridge!': {
    'pt-BR': 'Construir uma canoa bem aqui em Lumbridge!',
    es: '¡Construir una canoa justo aquí en Lumbridge!',
  },
  'Thanks Bill!': {
    'pt-BR': 'Obrigado, Bill!',
    es: '¡Gracias, Bill!',
  },
  'Cross my palm with 1 silver coin, traveller, and gaze into the crystal ball...': {
    'pt-BR': 'Coloque 1 moeda na minha mão, viajante, e contemple a bola de cristal...',
    es: 'Pon 1 moneda en mi palma, viajero, y contempla la bola de cristal...',
  },
  'I see a dark shadow rising over Varrock: DELRITH! Remember the sacred banishing words: "Carlem Aber Camerinthum Purchai Gabindo"!': {
    'pt-BR': 'Vejo uma sombra obscura erguendo-se sobre Varrock: DELRITH! Lembre-se das palavras sagradas de banimento: "Carlem Aber Camerinthum Purchai Gabindo"!',
    es: 'Veo una sombra oscura alzándose sobre Varrock: ¡DELRITH! Recuerda las palabras sagradas de destierro: "¡Carlem Aber Camerinthum Purchai Gabindo"!',
  },
  'Pay 1 coin for the Demon Slayer vision!': {
    'pt-BR': 'Pagar 1 moeda pela visão de Demon Slayer!',
    es: '¡Pagar 1 moneda por la visión de Demon Slayer!',
  },
  'Spooky — goodbye.': {
    'pt-BR': 'Assustador — adeus.',
    es: 'Qué escalofrío — adiós.',
  },
  'Gypsy Aris reveals the Demon Slayer incantation: "Carlem Aber Camerinthum Purchai Gabindo"! Seek Sir Prysin in Varrock Palace!': {
    'pt-BR': 'Gypsy Aris revela o encantamento de Demon Slayer: "Carlem Aber Camerinthum Purchai Gabindo"! Procure Sir Prysin no Varrock Palace!',
    es: '¡Gypsy Aris revela el conjuro de Demon Slayer: "Carlem Aber Camerinthum Purchai Gabindo"! ¡Busca a Sir Prysin en el Varrock Palace!',
  },
  'Welcome to Mill Lane Mill! Pick Wheat in the golden field outside, climb to the top floor to fill the Hopper, pull the Hopper Controls, and collect flour in a Pot downstairs!': {
    'pt-BR': 'Bem-vindo ao Mill Lane Mill! Colha Wheat no campo dourado lá fora, suba até o último andar para encher o Hopper, puxe os Hopper Controls e colete farinha em um Pot no andar de baixo!',
    es: '¡Bienvenido a Mill Lane Mill! Recoge Wheat en el campo dorado de afuera, sube al último piso para llenar el Hopper, acciona los Hopper Controls y recoge la harina en un Pot abajo!',
  },
  'Blessings of Saradomin upon you! Bring me an Unblessed silver symbol and I will bless it into a Holy Symbol (+8 Prayer)!': {
    'pt-BR': 'Bênçãos de Saradomin sobre você! Traga-me um Unblessed silver symbol e eu o abençoarei em um Holy Symbol (+8 Prayer)!',
    es: '¡Bendiciones de Saradomin sobre ti! ¡Tráeme un Unblessed silver symbol y lo bendeciré en un Holy Symbol (+8 Prayer)!',
  },
  'Please bless my Unblessed symbol!': {
    'pt-BR': 'Por favor, abençoe meu Unblessed symbol!',
    es: '¡Por favor, bendice mi Unblessed symbol!',
  },
  'Peace be with you.': {
    'pt-BR': 'A paz esteja com você.',
    es: 'La paz sea contigo.',
  },
  'Craft a Silver bar with a Holy mould at a furnace and string it with a Ball of wool first.': {
    'pt-BR': 'Forje uma Silver bar com um Holy mould em uma fornalha e amarre com uma Ball of wool primeiro.',
    es: 'Forja una Silver bar con un Holy mould en un horno y átala primero con una Ball of wool.',
  },
  'Brother Jered blesses your silver symbol into a radiant Holy symbol (+8 Prayer bonus)!': {
    'pt-BR': 'Brother Jered abençoa seu símbolo de prata em um radiante Holy symbol (+8 de bônus de Prayer)!',
    es: '¡Brother Jered bendice tu símbolo de plata en un radiante Holy symbol (+8 de bonificación de Prayer)!',
  },
  "Welcome to Falador's finest Hair Salon! Fancy a brand new haircut or beard trim for 2,000 coins?": {
    'pt-BR': 'Bem-vindo ao melhor salão de beleza de Falador! Que tal um novo corte de cabelo ou barba por 2.000 moedas?',
    es: '¡Bienvenido a la mejor peluquería de Falador! ¿Te gustaría un nuevo corte de pelo o recorte de barba por 2.000 monedas?',
  },
  'Yes! Open Hair Salon (2,000 gp)': {
    'pt-BR': 'Sim! Abrir Salão de Cabelo (2.000 gp)',
    es: '¡Sí! Abrir Peluquería (2.000 gp)',
  },
  'Not today.': {
    'pt-BR': 'Hoje não.',
    es: 'Hoy no.',
  },
  'Greetings! By arcane alchemy I can reshape your body type or skin tone for 3,000 gold coins!': {
    'pt-BR': 'Saudações! Por meio de alquimia arcana posso remodelar seu corpo ou tom de pele por 3.000 moedas de ouro!',
    es: '¡Saludos! ¡Mediante alquimia arcana puedo transformar tu complexión o tono de piel por 3.000 monedas de oro!',
  },
  'Yes! Open Makeover (3,000 gp)': {
    'pt-BR': 'Sim! Abrir Transformação (3.000 gp)',
    es: '¡Sí! Abrir Cambio de Aspecto (3.000 gp)',
  },
  "Ahoy! I'm Ned of Draynor Village. I weave sturdy Rope (15 gp or 4 Balls of Wool) and Woollen Wigs (3 Balls of Wool)!": {
    'pt-BR': 'Ahoy! Eu sou Ned de Draynor Village. Eu tranço Rope resistente (15 gp ou 4 Balls of Wool) e Woollen Wigs (3 Balls of Wool)!',
    es: '¡Ahoy! Soy Ned de Draynor Village. ¡Tejo Rope resistente (15 gp o 4 Balls of Wool) y Woollen Wigs (3 Balls of Wool)!',
  },
  'Weave a Wig for Prince Ali (3 Balls of Wool)': {
    'pt-BR': 'Trançar uma Wig para Prince Ali (3 Balls of Wool)',
    es: 'Tejer una Wig para Prince Ali (3 Balls of Wool)',
  },
  'Buy a Rope (15 coins)': {
    'pt-BR': 'Comprar uma Rope (15 moedas)',
    es: 'Comprar una Rope (15 monedas)',
  },
  'Farewell, Ned.': {
    'pt-BR': 'Adeus, Ned.',
    es: 'Adiós, Ned.',
  },
  'Ned needs 3 Balls of wool to weave a Wig.': {
    'pt-BR': 'Ned precisa de 3 Balls of wool para trançar uma Wig.',
    es: 'Ned necesita 3 Balls of wool para tejer una Wig.',
  },
  'Ned weaves a fine Wig! Dye it with Yellow dye to make a Blonde wig.': {
    'pt-BR': 'Ned trança uma bela Wig! Tinja-a com Yellow dye para fazer uma Blonde wig.',
    es: '¡Ned teje una fina Wig! Tíñela con Yellow dye para hacer una Blonde wig.',
  },
  'You need 15 coins to buy a Rope from Ned.': {
    'pt-BR': 'Você precisa de 15 moedas para comprar uma Rope de Ned.',
    es: 'Necesitas 15 monedas para comprar una Rope a Ned.',
  },
  'Ned sells you a sturdy coil of Rope for 15 coins.': {
    'pt-BR': 'Ned vende a você um rolo resistente de Rope por 15 moedas.',
    es: 'Ned te vende un rollo resistente de Rope por 15 monedas.',
  },
  'The ancient chest is sealed tight. Speak to the Guildmaster and Oziach about Dragon Slayer first!': {
    'pt-BR': 'O baú antigo está bem lacrado. Fale primeiro com o Guildmaster e Oziach sobre Dragon Slayer!',
    es: 'El antiguo cofre está herméticamente sellado. ¡Habla primero con el Guildmaster y Oziach sobre Dragon Slayer!',
  },
  "You have already recovered Melzar's piece of the Crandor map.": {
    'pt-BR': 'Você já recuperou o pedaço de Melzar do Crandor map.',
    es: 'Ya has recuperado el trozo de Melzar del Crandor map.',
  },
  "You unlock Melzar's chest and recover the Melzar Crandor map piece!": {
    'pt-BR': 'Você destranca o baú de Melzar e recupera o pedaço de Melzar do Crandor map!',
    es: '¡Abres el cofre de Melzar y recuperas el trozo de Melzar del Crandor map!',
  },
  'A heavily guarded Phoenix Gang vault chest. Read the Shield of Arrav book in Varrock Palace Library first!': {
    'pt-BR': 'Um baú muito vigiado do cofre da Phoenix Gang. Leia o livro sobre Shield of Arrav na Varrock Palace Library primeiro!',
    es: 'Un cofre fuertemente custodiado de la bóveda de la Phoenix Gang. ¡Lee primero el libro de Shield of Arrav en la Varrock Palace Library!',
  },
  'You already have the Phoenix Left Half of the Shield of Arrav.': {
    'pt-BR': 'Você já tem a metade esquerda da Phoenix do Shield of Arrav.',
    es: 'Ya tienes la mitad izquierda de la Phoenix del Shield of Arrav.',
  },
  'You claim the Left Half of the Shield of Arrav from the Phoenix Vault Chest! Bring it to Curator Haig Halen!': {
    'pt-BR': 'Você pega a metade esquerda do Shield of Arrav do Phoenix Vault Chest! Leve-a para Curator Haig Halen!',
    es: '¡Reclamas la mitad izquierda del Shield of Arrav del Phoenix Vault Chest! ¡Llévasela a Curator Haig Halen!',
  },
  'A locked Black Arm Gang cupboard. Speak to Reldo or Katrine about Shield of Arrav first!': {
    'pt-BR': 'Um armário trancado da Black Arm Gang. Fale primeiro com Reldo ou Katrine sobre Shield of Arrav!',
    es: 'Un armario cerrado de la Black Arm Gang. ¡Habla primero con Reldo o Katrine sobre Shield of Arrav!',
  },
  'You already have the Black Arm Right Half of the Shield of Arrav.': {
    'pt-BR': 'Você já tem a metade direita da Black Arm do Shield of Arrav.',
    es: 'Ya tienes la mitad derecha de la Black Arm del Shield of Arrav.',
  },
  'You search the Black Arm Cupboard and claim the Right Half of the Shield of Arrav! Bring it to Curator Haig Halen!': {
    'pt-BR': 'Você vasculha o Black Arm Cupboard e pega a metade direita do Shield of Arrav! Leve-a para Curator Haig Halen!',
    es: '¡Registras el Black Arm Cupboard y reclamas la mitad derecha del Shield of Arrav! ¡Llévasela a Curator Haig Halen!',
  },
  'The crate is already full (10/10 bananas). Speak to Luthas to ship it!': {
    'pt-BR': 'A caixa já está cheia (10/10 bananas). Fale com Luthas para despachá-la!',
    es: 'La caja ya está llena (10/10 bananas). ¡Habla con Luthas para enviarla!',
  },
  'Wydin warns you: "Hey! Only employees wearing a White Apron may search my backroom crates!"': {
    'pt-BR': 'Wydin avisa você: "Ei! Apenas funcionários vestindo um White Apron podem mexer nas caixas dos fundos!"',
    es: 'Wydin te advierte: "¡Oye! ¡Solo los empleados que lleven un White Apron pueden revisar las cajas de mi trastienda!"',
  },
  'You rummage beneath the bananas and recover your smuggled bottle of Karamjan rum! Bring it to Redbeard Frank!': {
    'pt-BR': 'Você remexe sob as bananas e recupera sua garrafa contrabandeada de Karamjan rum! Leve-a para Redbeard Frank!',
    es: '¡Rebuscas bajo las bananas y recuperas tu botella de contrabando de Karamjan rum! ¡Llévasela a Redbeard Frank!',
  },
  "Just crates of Musa Point bananas. Pack Karamjan rum into Luthas's crate on Karamja first!": {
    'pt-BR': 'Apenas caixas de bananas de Musa Point. Coloque Karamjan rum na caixa de Luthas em Karamja primeiro!',
    es: 'Solo cajas de bananas de Musa Point. ¡Esconde primero Karamjan rum en la caja de Luthas en Karamja!',
  },
  'A magical Tele Block prevents you from activating the ancient obelisk!': {
    'pt-BR': 'Um Tele Block mágico impede você de ativar o antigo obelisco!',
    es: '¡Un Tele Block mágico te impide activar el antiguo obelisco!',
  },
  'You unlock the Muddy Chest and claim an Uncut ruby, Mithril bar, Law/Death/Chaos runes, Anchovy pizza & 50 coins!': {
    'pt-BR': 'Você destranca o Muddy Chest e recebe Uncut ruby, Mithril bar, runas Law/Death/Chaos, Anchovy pizza e 50 moedas!',
    es: '¡Abres el Muddy Chest y obtienes Uncut ruby, Mithril bar, runas Law/Death/Chaos, Anchovy pizza y 50 monedas!',
  },
  'You pick a strange Draynor Manor cabbage.': {
    'pt-BR': 'Você colhe um estranho Draynor Manor cabbage.',
    es: 'Recoges un extraño Draynor Manor cabbage.',
  },
  'You pick a fresh cabbage.': {
    'pt-BR': 'Você colhe um cabbage fresco.',
    es: 'Recoges un cabbage fresco.',
  },
  'You pick an onion.': {
    'pt-BR': 'Você colhe uma onion.',
    es: 'Recoges una onion.',
  },
  'You dig up a fresh potato.': {
    'pt-BR': 'Você desenterra uma potato fresca.',
    es: 'Desentierras una potato fresca.',
  },
  'You pick some juicy redberries from the bush.': {
    'pt-BR': 'Você colhe algumas redberries suculentas do arbusto.',
    es: 'Recoges algunas redberries jugosas del arbusto.',
  },
  'You carefully pick some poisonous Cadava berries.': {
    'pt-BR': 'Você colhe cuidadosamente algumas Cadava berries venenosas.',
    es: 'Recoges con cuidado algunas Cadava berries venenosas.',
  },
  'You pick a ripe banana from the tree.': {
    'pt-BR': 'Você colhe uma banana madura da árvore.',
    es: 'Recoges una banana madura del árbol.',
  },
  'The cauldron bubbles ominously. Speak to Hetty first.': {
    'pt-BR': 'O caldeirão borbulha de forma sinistra. Fale com Hetty primeiro.',
    es: 'El caldero burbujea de forma siniestra. Habla primero con Hetty.',
  },
  "You sneak Sir Vyvin's sword portrait out of the cupboard! Bring it to Thurgo on Mudskipper Point!": {
    'pt-BR': 'Você tira escondido o retrato da espada de Sir Vyvin do armário! Leve-o para Thurgo em Mudskipper Point!',
    es: '¡Sacas a escondidas el retrato de la espada de Sir Vyvin del armario! ¡Llévaselo a Thurgo en Mudskipper Point!',
  },
  'Equip a Bronze med helm and Iron chainbody to infiltrate without raising the alarm!': {
    'pt-BR': 'Equipe um Bronze med helm e uma Iron chainbody para se infiltrar sem disparar o alarme!',
    es: '¡Equipa un Bronze med helm y una Iron chainbody para infiltrarte sin dar la alarma!',
  },
  'Through the grill you overhear the Witch: "My invincibility potion is nearly ready — anything like a normal Cabbage would ruin it!" Now drop a normal Cabbage into the cauldron hole!': {
    'pt-BR': 'Pela grade você escuta a bruxa: "Minha poção de invencibilidade está quase pronta — qualquer coisa como um Cabbage normal a arruinaria!" Agora jogue um Cabbage normal pelo buraco do caldeirão!',
    es: 'Por la rejilla escuchas a la bruja: "¡Mi poción de invencibilidad está casi lista — algo como un Cabbage normal la arruinaría!" ¡Ahora arroja un Cabbage normal por el agujero del caldero!',
  },
  "SPLASH! You push a normal Cabbage through the hole straight into the Witch's cauldron, ruining the potion! Return to Sir Amik Varze!": {
    'pt-BR': 'SPLASH! Você empurra um Cabbage normal pelo buraco direto no caldeirão da bruxa, arruinando a poção! Volte para Sir Amik Varze!',
    es: '¡SPLASH! Empujas un Cabbage normal por el agujero directo al caldero de la bruja, ¡arruinando la poción! ¡Vuelve con Sir Amik Varze!',
  },
  'Bring a normal Cabbage (not a Draynor Manor cabbage!) and drop it down the cauldron hole.': {
    'pt-BR': 'Traga um Cabbage normal (não um Draynor Manor cabbage!) e jogue-o pelo buraco do caldeirão.',
    es: 'Trae un Cabbage normal (¡no un Draynor Manor cabbage!) y arrójalo por el agujero del caldero.',
  },
  'You unlock Hector\'s chest and find a Pirate message: "Visit the city of the White Knights. In the park, Saradomin points to the X which marks the spot."': {
    'pt-BR': 'Você destranca o baú de Hector e encontra uma Pirate message: "Visite a cidade dos White Knights. No parque, Saradomin aponta para o X que marca o local."',
    es: 'Abres el cofre de Hector y encuentras un Pirate message: "Visita la ciudad de los White Knights. En el parque, Saradomin señala la X que marca el lugar."',
  },
  'You grab 2 Phoenix crossbows from the storeroom! Deliver them to Katrine!': {
    'pt-BR': 'Você pega 2 Phoenix crossbows do depósito! Entregue-as para Katrine!',
    es: '¡Tomas 2 Phoenix crossbows del almacén! ¡Entrégaselas a Katrine!',
  },
  'The oil-can chamber gate clicks open!': {
    'pt-BR': 'O portão da câmara da lata de óleo se destranca com um clique!',
    es: '¡La puerta de la cámara de la aceitera se abre con un clic!',
  },
  "You pour the water down the drain — Sir Prysin's key washes down into Varrock Sewers directly below!": {
    'pt-BR': 'Você despeja a água pelo ralo — a chave de Sir Prysin desce direto para os Varrock Sewers logo abaixo!',
    es: '¡Viertes el agua por el desagüe — la llave de Sir Prysin cae directo a los Varrock Sewers justo debajo!',
  },
  "Wait — this is a Draynor Manor cabbage! The Witch's potion can ONLY be sabotaged by a normal cabbage!": {
    'pt-BR': 'Espere — este é um Draynor Manor cabbage! A poção da bruxa SÓ pode ser sabotada com um cabbage normal!',
    es: '¡Espera — este es un Draynor Manor cabbage! ¡La poción de la bruja SOLO puede sabotearse con un cabbage normal!',
  },
  "SPLASH! The cabbage plunges straight into the cauldron and ruins the Black Knights' invincibility potion! Return to Sir Amik Varze!": {
    'pt-BR': 'SPLASH! O repolho mergulha direto no caldeirão e arruína a poção de invencibilidade dos Black Knights! Volte para Sir Amik Varze!',
    es: '¡SPLASH! El repollo cae directo en el caldero y arruina la poción de invencibilidad de los Black Knights! ¡Regresa con Sir Amik Varze!',
  },
  "You stash the Karamjan rum carefully inside Luthas's shipping crate!": {
    'pt-BR': 'Você guarda o Karamjan rum cuidadosamente dentro da caixa de despacho de Luthas!',
    es: '¡Escondes el Karamjan rum con cuidado dentro de la caja de envío de Luthas!',
  },
  'You deliberately burn the cooked meat to a crisp.': {
    'pt-BR': 'Você queima deliberadamente a carne cozida até ficar torrada.',
    es: 'Quemas deliberadamente la carne cocinada hasta dejarla carbonizada.',
  },
  'You fit the two skull halves together to make a Strange skull!': {
    'pt-BR': 'Você encaixa as duas metades do crânio para formar um Strange skull!',
    es: '¡Encajas las dos mitades del cráneo para crear un Strange skull!',
  },
  'You join the two pieces to make a Runed sceptre!': {
    'pt-BR': 'Você une as duas peças para formar um Runed sceptre!',
    es: '¡Unes las dos piezas para formar un Runed sceptre!',
  },
  'You assemble the legendary Skull sceptre (5 Barbarian Village teleports)!': {
    'pt-BR': 'Você monta o lendário Skull sceptre (5 teleportes para Barbarian Village)!',
    es: '¡Ensamblas el legendario Skull sceptre (5 teletransportes a Barbarian Village)!',
  },
  'You forge all three Imcando relics into a powerful Barronite mace!': {
    'pt-BR': 'Você forja todas as três relíquias Imcando em uma poderosa Barronite mace!',
    es: '¡Forjas las tres reliquias Imcando en una poderosa Barronite mace!',
  },
  'Your Chronicle is already at maximum capacity (1,000 charges).': {
    'pt-BR': 'Seu Chronicle já está na capacidade máxima (1.000 cargas).',
    es: 'Tu Chronicle ya está a máxima capacidad (1.000 cargas).',
  },
  'You mix the blue and yellow dyes to make Green dye.': {
    'pt-BR': 'Você mistura as tintas azul e amarela para fazer Green dye.',
    es: 'Mezclas los tintes azul y amarillo para hacer Green dye.',
  },
  'You mix the red and blue dyes to make Purple dye.': {
    'pt-BR': 'Você mistura as tintas vermelha e azul para fazer Purple dye.',
    es: 'Mezclas los tintes rojo y azul para hacer Purple dye.',
  },
  "You dye the woollen wig bright blonde for Prince Ali's disguise!": {
    'pt-BR': 'Você tinge a peruca de lã de loiro vivo para o disfarce de Prince Ali!',
    es: '¡Tiñes la peluca de lana de rubio brillante para el disfraz de Prince Ali!',
  },
  'You mix the clay and water into Soft clay.': {
    'pt-BR': 'Você mistura a argila e a água para fazer Soft clay.',
    es: 'Mezclas la arcilla y el agua para hacer Soft clay.',
  },
  'You need level 41 Crafting to make a Studded body.': {
    'pt-BR': 'Você precisa de nível 41 de Crafting para fazer um Studded body.',
    es: 'Necesitas nivel 41 de Crafting para hacer un Studded body.',
  },
  'You reinforce the leather body with steel studs!': {
    'pt-BR': 'Você reforça o peitoral de couro com rebites de aço!',
    es: '¡Refuerzas la coraza de cuero con tachuelas de acero!',
  },
  'You need level 44 Crafting to make Studded chaps.': {
    'pt-BR': 'Você precisa de nível 44 de Crafting para fazer Studded chaps.',
    es: 'Necesitas nivel 44 de Crafting para hacer Studded chaps.',
  },
  'You reinforce the leather chaps with steel studs!': {
    'pt-BR': 'Você reforça as perneiras de couro com rebites de aço!',
    es: '¡Refuerzas las chaparreras de cuero con tachuelas de acero!',
  },
  'What type of dough would you like to mix from Flour and Water?': {
    'pt-BR': 'Que tipo de massa você gostaria de preparar com Flour e Water?',
    es: '¿Qué tipo de masa te gustaría mezclar con Flour y Water?',
  },
  'Bread dough (Lvl 1)': {
    'pt-BR': 'Bread dough (Nív. 1)',
    es: 'Bread dough (Niv. 1)',
  },
  'Pastry dough — for Pies (Lvl 1)': {
    'pt-BR': 'Pastry dough — para tortas (Nív. 1)',
    es: 'Pastry dough — para pasteles (Niv. 1)',
  },
  'Pizza base — for Pizzas (Lvl 1)': {
    'pt-BR': 'Pizza base — para pizzas (Nív. 1)',
    es: 'Pizza base — para pizzas (Niv. 1)',
  },
  'You press the pastry dough neatly into the pie dish.': {
    'pt-BR': 'Você acomoda a massa folhada perfeitamente na forma de torta.',
    es: 'Acomodas la masa de hojaldre cuidadosamente en el molde para pastel.',
  },
  'You fill the pie shell with Redberries. Bake it on a range!': {
    'pt-BR': 'Você recheia a base da torta com Redberries. Asse-a em um fogão!',
    es: 'Rellenas la base del pastel con Redberries. ¡Hornéalo en una cocina!',
  },
  'You fill the pie shell with cooked meat. Bake it on a range!': {
    'pt-BR': 'Você recheia a base da torta com carne cozida. Asse-a em um fogão!',
    es: 'Rellenas la base del pastel con carne cocinada. ¡Hornéalo en una cocina!',
  },
  'You fill the pie shell with cooking apples. Bake it on a range!': {
    'pt-BR': 'Você recheia a base da torta com maçãs de cozinha. Asse-a em um fogão!',
    es: 'Rellenas la base del pastel con manzanas de cocina. ¡Hornéalo en una cocina!',
  },
  'You spread tomato sauce onto the pizza base.': {
    'pt-BR': 'Você espalha molho de tomate na base da pizza.',
    es: 'Untas salsa de tomate sobre la base de pizza.',
  },
  'You sprinkle cheese onto the pizza. Bake it on a range!': {
    'pt-BR': 'Você polvilha queijo sobre a pizza. Asse-a em um fogão!',
    es: 'Espolvoreas queso sobre la pizza. ¡Hornéala en una cocina!',
  },
  'You need level 45 Cooking to make a Meat pizza.': {
    'pt-BR': 'Você precisa de nível 45 de Cooking para fazer uma Meat pizza.',
    es: 'Necesitas nivel 45 de Cooking para hacer una Meat pizza.',
  },
  'You add cooked meat to make a Meat pizza!': {
    'pt-BR': 'Você adiciona carne cozida para fazer uma Meat pizza!',
    es: '¡Añades carne cocinada para hacer una Meat pizza!',
  },
  'You need level 55 Cooking to make an Anchovy pizza.': {
    'pt-BR': 'Você precisa de nível 55 de Cooking para fazer uma Anchovy pizza.',
    es: 'Necesitas nivel 55 de Cooking para hacer una Anchovy pizza.',
  },
  'You add anchovies to make an Anchovy pizza!': {
    'pt-BR': 'Você adiciona anchovas para fazer uma Anchovy pizza!',
    es: '¡Añades anchoas para hacer una Anchovy pizza!',
  },
  'You need level 50 Cooking to make a Chocolate cake.': {
    'pt-BR': 'Você precisa de nível 50 de Cooking para fazer um Chocolate cake.',
    es: 'Necesitas nivel 50 de Cooking para hacer un Chocolate cake.',
  },
  'You frost the cake with rich chocolate!': {
    'pt-BR': 'Você cobre o bolo com chocolate cremoso!',
    es: '¡Cubres el pastel con rico chocolate!',
  },
  'You need level 35 Cooking to make a Jug of wine.': {
    'pt-BR': 'Você precisa de nível 35 de Cooking para fazer um Jug of wine.',
    es: 'Necesitas nivel 35 de Cooking para hacer un Jug of wine.',
  },
  'Oh dear, the grapes fermented into a Jug of bad wine.': {
    'pt-BR': 'Oh não, as uvas fermentaram em um Jug of bad wine.',
    es: 'Oh vaya, las uvas fermentaron en un Jug of bad wine.',
  },
  'You ferment the grapes into a fine Jug of wine! (+200 Cooking XP)': {
    'pt-BR': 'Você fermenta as uvas em um excelente Jug of wine! (+200 XP de Cooking)',
    es: '¡Fermentas las uvas en un fino Jug of wine! (+200 XP de Cooking)',
  },
  'You combine potato and cooked meat in water to make an Uncooked stew!': {
    'pt-BR': 'Você combina batata e carne cozida na água para fazer um Uncooked stew!',
    es: '¡Combinas patata y carne cocinada en agua para hacer un Uncooked stew!',
  },
  'You mix the egg, milk, and flour in the cake tin! Bake it on a range!': {
    'pt-BR': 'Você mistura ovo, leite e farinha na forma de bolo! Asse-o em um fogão!',
    es: '¡Mezclas huevo, leche y harina en el molde de pastel! ¡Hornéalo en una cocina!',
  },
  "Clue 1/4: Dig outside Bob's Brilliant Axes in Lumbridge.": {
    'pt-BR': "Pista 1/4: Cave do lado de fora da Bob's Brilliant Axes em Lumbridge.",
    es: "Pista 1/4: Cava afuera de Bob's Brilliant Axes en Lumbridge.",
  },
  'Clue 2/4: Dig right behind Lumbridge Castle Kitchen.': {
    'pt-BR': 'Pista 2/4: Cave logo atrás da cozinha do Lumbridge Castle.',
    es: 'Pista 2/4: Cava justo detrás de la cocina del Lumbridge Castle.',
  },
  'Clue 3/4: Dig south of Draynor Village Jail.': {
    'pt-BR': 'Pista 3/4: Cave ao sul de Draynor Village Jail.',
    es: 'Pista 3/4: Cava al sur de Draynor Village Jail.',
  },
  'Clue 4/4: Dig inside the Draynor Village Pig Pen!': {
    'pt-BR': 'Pista 4/4: Cave dentro do chiqueiro de Draynor Village!',
    es: '¡Pista 4/4: Cava dentro del corral de cerdos de Draynor Village!',
  },
  '[Pirate Message] Visit the city of the White Knights. In the park, Saradomin points to the X which marks the spot.': {
    'pt-BR': '[Pirate Message] Visite a cidade dos White Knights. No parque, Saradomin aponta para o X que marca o local.',
    es: '[Pirate Message] Visita la ciudad de los White Knights. En el parque, Saradomin señala la X que marca el lugar.',
  },
  'Gardener shouts: "Oi! Keep off the flowers!" Defeat the Gardener and dig again!': {
    'pt-BR': 'Gardener grita: "Ei! Fique longe das flores!" Derrote o Gardener e cave novamente!',
    es: 'Gardener grita: "¡Oye! ¡Aléjate de las flores!" ¡Derrota al Gardener y cava de nuevo!',
  },
  'X Marks the Spot (1/4): Found Clue 2! Dig near Lumbridge Castle Kitchen!': {
    'pt-BR': 'X Marks the Spot (1/4): Pista 2 encontrada! Cave perto da cozinha do Lumbridge Castle!',
    es: '¡X Marks the Spot (1/4): Pista 2 encontrada! ¡Cava cerca de la cocina del Lumbridge Castle!',
  },
  'X Marks the Spot (2/4): Found Clue 3! Head west to Draynor Village Jail and dig!': {
    'pt-BR': 'X Marks the Spot (2/4): Pista 3 encontrada! Vá para oeste até Draynor Village Jail e cave!',
    es: '¡X Marks the Spot (2/4): Pista 3 encontrada! ¡Ve al oeste hacia Draynor Village Jail y cava!',
  },
  'X Marks the Spot (3/4): Found a Mysterious orb! Dig inside the Draynor Pig Pen!': {
    'pt-BR': 'X Marks the Spot (3/4): Mysterious orb encontrada! Cave dentro do chiqueiro de Draynor!',
    es: '¡X Marks the Spot (3/4): Mysterious orb encontrada! ¡Cava dentro del corral de cerdos de Draynor!',
  },
  'You unearth the Ancient casket! Deliver it to Veos at Port Sarim Docks (or The Sheared Ram)!': {
    'pt-BR': 'Você desenterra o Ancient casket! Entregue-o para Veos em Port Sarim Docks (ou The Sheared Ram)!',
    es: '¡Desentierras el Ancient casket! ¡Entrégaselo a Veos en Port Sarim Docks (o The Sheared Ram)!',
  },
  "The rat drops a Rat's tail for Hetty's potion!": {
    'pt-BR': "O rato derruba uma Rat's tail para a poção de Hetty!",
    es: "¡La rata suelta una Rat's tail para la poción de Hetty!",
  },
  'Jonny the Beard drops the Intel report! Return to Straven!': {
    'pt-BR': 'Jonny the Beard derruba o Intel report! Volte para Straven!',
    es: '¡Jonny the Beard suelta el Intel report! ¡Regresa con Straven!',
  },
  "You defeated the Gardener! Dig with your Spade again to claim Hector's Treasure!": {
    'pt-BR': 'Você derrotou o Gardener! Cave com sua Spade novamente para pegar o tesouro de Hector!',
    es: '¡Derrotaste al Gardener! ¡Cava de nuevo con tu Spade para reclamar el tesoro de Hector!',
  },
  'You defeated Ithoi the Navigator! Report back to Captain Tock to lift the Corsair Curse!': {
    'pt-BR': 'Você derrotou Ithoi the Navigator! Reporte a Captain Tock para acabar com a Corsair Curse!',
    es: '¡Derrotaste a Ithoi the Navigator! ¡Informa a Captain Tock para levantar la Corsair Curse!',
  },
  'You vanquished the Ancient Guardian! Speak with Willow to finish Below Ice Mountain!': {
    'pt-BR': 'Você venceu o Ancient Guardian! Fale com Willow para concluir Below Ice Mountain!',
    es: '¡Venciste al Ancient Guardian! ¡Habla con Willow para terminar Below Ice Mountain!',
  },
  'A Giant key drops from the Hill Giant! (Unlocks Obor in Edgeville Dungeon!)': {
    'pt-BR': 'Uma Giant key cai do Hill Giant! (Libera Obor em Edgeville Dungeon!)',
    es: '¡Una Giant key cae del Hill Giant! (¡Desbloquea a Obor en Edgeville Dungeon!)',
  },
  'A Mossy key drops from the Moss Giant! (Unlocks Bryophyta in Varrock Sewers!)': {
    'pt-BR': 'Uma Mossy key cai do Moss Giant! (Libera Bryophyta em Varrock Sewers!)',
    es: '¡Una Mossy key cae del Moss Giant! (¡Desbloquea a Bryophyta en Varrock Sewers!)',
  },

  // =========================================================================
  // 8. BONUS EXPANSION (DRUIDIC RITUAL, LOST CITY, WARRIORS' GUILD, BARROWS, MOLE, KBD) (511–606)
  // =========================================================================
  'You have been poisoned!': {
    'pt-BR': 'Você foi envenenado!',
    es: '¡Has sido envenenado!',
  },
  'You do not have enough special attack energy (needs 100%).': {
    'pt-BR': 'Você não tem energia de ataque especial suficiente (requer 100%).',
    es: 'No tienes suficiente energía de ataque especial (requiere 100%).',
  },
  'Raarrrrrgggggghh!': {
    'pt-BR': 'Raarrrrrgggggghh!',
    es: '¡Raarrrrrgggggghh!',
  },
  'You do not have enough special attack energy (needs 50%).': {
    'pt-BR': 'Você não tem energia de ataque especial suficiente (requer 50%).',
    es: 'No tienes suficiente energía de ataque especial (requiere 50%).',
  },
  'You unleash an instant Quick Smash!': {
    'pt-BR': 'Você dispara um Quick Smash instantâneo!',
    es: '¡Desatas un Quick Smash instantáneo!',
  },
  'Your run energy has been drained by an Abyssal whip!': {
    'pt-BR': 'Sua energia de corrida foi drenada por um Abyssal whip!',
    es: '¡Tu energía de carrera fue drenada por un Abyssal whip!',
  },
  "Your Abyssal whip drains your foe's run energy!": {
    'pt-BR': 'Seu Abyssal whip drena a energia de corrida do seu oponente!',
    es: '¡Tu Abyssal whip drena la energía de carrera de tu enemigo!',
  },
  'You drink some of the foul liquid. Your Hitpoints and Defence surge!': {
    'pt-BR': 'Você bebe um pouco do líquido amargo. Seus Hitpoints e Defence aumentam drasticamente!',
    es: 'Bebes un poco del líquido amargo. ¡Tus Hitpoints y Defence aumentan de golpe!',
  },
  'You drink some of your super restore potion.': {
    'pt-BR': 'Você bebe um pouco da sua super restore potion.',
    es: 'Bebes un poco de tu super restore potion.',
  },
  'You feel shocked and slightly weakened!': {
    'pt-BR': 'Você leva um choque e se sente levemente enfraquecido!',
    es: '¡Sientes una descarga y quedas ligeramente debilitado!',
  },
  'You have been frozen solid for a moment!': {
    'pt-BR': 'Você ficou congelado por um momento!',
    es: '¡Has quedado congelado por un momento!',
  },
  "Verac's flail smashes right through your Protection Prayer!": {
    'pt-BR': 'O mangual de Verac atravessa diretamente sua Protection Prayer!',
    es: '¡El mayal de Verac atraviesa directamente tu Protection Prayer!',
  },
  '*Burrows underground!*': {
    'pt-BR': '*Escava para o subsolo!*',
    es: '*¡Excava bajo tierra!*',
  },
  'You dig into the mole hill, discovering fresh tunnels below Falador Park.': {
    'pt-BR': 'Você cava no monte de toupeira, descobrindo túneis recentes sob Falador Park.',
    es: 'Cavas en el montículo de topo, descubriendo túneles recientes bajo Falador Park.',
  },
  "You dig through the Falador Park mole hill and tumble straight into the Giant Mole's Lair!": {
    'pt-BR': "Você cava pelo monte de toupeira de Falador Park e cai direto no Giant Mole's Lair!",
    es: "¡Cavas a través del montículo de topo de Falador Park y caes directo en el Giant Mole's Lair!",
  },
  "Show your new Defender to Kamfreena to earn your Warriors' Guild commendation!": {
    'pt-BR': "Mostre seu novo Defender para Kamfreena para receber sua condecoração da Warriors' Guild!",
    es: "¡Muestra tu nuevo Defender a Kamfreena para obtener tu condecoración de la Warriors' Guild!",
  },
  'You defeated the Tree Spirit and claimed a Dramen branch! Use a Knife on it to carve a Dramen staff!': {
    'pt-BR': 'Você derrotou o Tree Spirit e pegou um Dramen branch! Use uma Knife nele para esculpir um Dramen staff!',
    es: '¡Derrotaste al Tree Spirit y obtuviste una Dramen branch! ¡Usa una Knife en ella para tallar un Dramen staff!',
  },
  'The damp swamp shed hums with faint fairy music... Speak to Shamus nearby and wield a Dramen staff to enter Zanaris!': {
    'pt-BR': 'A cabana úmida do pântano vibra com uma suave música de fadas... Fale com Shamus por perto e empunhe um Dramen staff para entrar em Zanaris!',
    es: 'La húmeda cabaña del pantano resuena con una suave música de hadas... ¡Habla con Shamus cerca y empuña un Dramen staff para entrar en Zanaris!',
  },
  'Your Dramen staff glows brightly as the shed shimmers with moonlit fairy magic!': {
    'pt-BR': 'Seu Dramen staff brilha intensamente enquanto a cabana cintila com magia feérica ao luar!',
    es: '¡Tu Dramen staff brilla con fuerza mientras la cabaña resplandece con magia feérica a la luz de la luna!',
  },
  'Your Dramen staff flashes! You step through the shed straight into the moonlit Fairy City of Zanaris! Speak with the Fairy shopkeeper!': {
    'pt-BR': 'Seu Dramen staff lampeja! Você atravessa a cabana direto para a iluminada Fairy City of Zanaris! Fale com a Fairy shopkeeper!',
    es: '¡Tu Dramen staff destella! ¡Cruzas la cabaña directo hacia la iluminada Fairy City of Zanaris! ¡Habla con la Fairy shopkeeper!',
  },
  'Your Dramen staff whisks you into the moonlit Fairy City of Zanaris!': {
    'pt-BR': 'Seu Dramen staff transporta você para a iluminada Fairy City of Zanaris!',
    es: '¡Tu Dramen staff te transporta a la iluminada Fairy City of Zanaris!',
  },
  'You step back through the fairy portal into Lumbridge Swamp.': {
    'pt-BR': 'Você retorna pelo portal das fadas para Lumbridge Swamp.',
    es: 'Regresas por el portal de las hadas hacia Lumbridge Swamp.',
  },
  '*Fairy sparkles!*': {
    'pt-BR': '*Brilhos de fada!*',
    es: '*¡Destellos de hada!*',
  },
  'The luminous Zanaris Fairy Ring hums with lunar energy! Visit the Fairy Shopkeeper east of the ring for Dragon weapons!': {
    'pt-BR': 'O luminoso Zanaris Fairy Ring vibra com energia lunar! Visite a Fairy Shopkeeper a leste do círculo para armas Dragon!',
    es: '¡El luminoso Zanaris Fairy Ring vibra con energía lunar! ¡Visita a la Fairy Shopkeeper al este del círculo para armas Dragon!',
  },
  'A pale enchanted Dramen Tree. Speak with Shamus in Lumbridge Swamp to learn its secret!': {
    'pt-BR': 'Uma pálida Dramen Tree encantada. Fale com Shamus em Lumbridge Swamp para descobrir seu segredo!',
    es: 'Un pálido Dramen Tree encantado. ¡Habla con Shamus en Lumbridge Swamp para conocer su secreto!',
  },
  'You must defeat me before touching this tree!': {
    'pt-BR': 'Você precisa me derrotar antes de tocar nesta árvore!',
    es: '¡Debes derrotarme antes de tocar este árbol!',
  },
  'A fierce Tree Spirit bursts from the Dramen Tree! Defeat it to cut a Dramen branch!': {
    'pt-BR': 'Um feroz Tree Spirit irrompe da Dramen Tree! Derrote-o para cortar um Dramen branch!',
    es: '¡Un feroz Tree Spirit surge del Dramen Tree! ¡Derrótalo para cortar una Dramen branch!',
  },
  'You cut a pale Dramen branch from the spirit tree. Use a Knife on it to carve a Dramen staff!': {
    'pt-BR': 'Você corta um pálido Dramen branch da árvore espiritual. Use uma Knife nele para esculpir um Dramen staff!',
    es: 'Cortas una pálida Dramen branch del árbol espiritual. ¡Usa una Knife en ella para tallar un Dramen staff!',
  },
  'You dare disturb my rest!': {
    'pt-BR': 'Você ousa perturbar o meu descanso!',
    es: '¡Te atreves a perturbar mi descanso!',
  },
  'The ancient Barrows chest is sealed tight! Defeat at least one Barrows Brother in the surrounding tombs first (defeat all 6 for maximum loot chance!).': {
    'pt-BR': 'O antigo baú de Barrows está bem lacrado! Derrote pelo menos um Barrows Brother nas tumbas ao redor primeiro (derrote todos os 6 para chance máxima de saque!).',
    es: '¡El antiguo cofre de Barrows está sellado! Derrota primero al menos a un Barrows Brother en las tumbas cercanas (¡derrota a los 6 para máxima probabilidad de botín!).',
  },
  'The Cauldron of Thunder crackles with druidic magic. Bring Raw beef, Raw rat meat, Raw bear meat, and Raw chicken to enchant them!': {
    'pt-BR': 'O Cauldron of Thunder crepita com magia druídica. Traga Raw beef, Raw rat meat, Raw bear meat e Raw chicken para encantá-los!',
    es: 'El Cauldron of Thunder chisporrotea con magia druídica. ¡Trae Raw beef, Raw rat meat, Raw bear meat y Raw chicken para encantarlos!',
  },
  "You dig through the mole hill with your Spade and drop into the Giant Mole's Lair!": {
    'pt-BR': "Você cava o monte de toupeira com sua Spade e desce para o Giant Mole's Lair!",
    es: "¡Cavas el montículo de topo con tu Spade y caes en el Giant Mole's Lair!",
  },
  "It looks dark and deep down there! Bring a Spade (check Wyson's shed nearby!) and dig on the mole hill to enter the Giant Mole's Lair!": {
    'pt-BR': "Parece escuro e fundo lá embaixo! Traga uma Spade (confira a cabana de Wyson por perto!) e cave no monte de toupeira para entrar no Giant Mole's Lair!",
    es: "¡Se ve oscuro y profundo ahí abajo! ¡Trae una Spade (revisa el cobertizo de Wyson cerca!) y cava en el montículo de topo para entrar al Giant Mole's Lair!",
  },
  'You pull the lever and escape back to the Wilderness Lava Maze!': {
    'pt-BR': 'Você puxa a alavanca e escapa de volta para o Wilderness Lava Maze!',
    es: '¡Accionas la palanca y escapas de vuelta al Wilderness Lava Maze!',
  },
  "You pull the ancient lever and teleport straight into the King Black Dragon's fiery Lair! (Equip an Anti-dragon shield!)": {
    'pt-BR': 'Você puxa a antiga alavanca e se teleporta direto para o covil flamejante do King Black Dragon! (Equipe um Anti-dragon shield!)',
    es: '¡Accionas la antigua palanca y te teletransportas directo a la guarida ardiente del King Black Dragon! (¡Equipa un Anti-dragon shield!)',
  },
  'With thunderous strikes on the anvil, you bind the Draconic visage to your Anti-dragon shield — forging a legendary Dragonfire shield! (+2,000 Smithing XP)': {
    'pt-BR': 'Com golpes trovejantes na bigorna, você funde o Draconic visage ao seu Anti-dragon shield — forjando um lendário Dragonfire shield! (+2.000 XP de Smithing)',
    es: 'Con golpes atronadores en el yunque, unes el Draconic visage a tu Anti-dragon shield — ¡forjando un legendario Dragonfire shield! (+2.000 XP de Smithing)',
  },
  'Attack potion(4)': { 'pt-BR': 'Attack potion(4)', es: 'Attack potion(4)' },
  'Prayer potion(4)': { 'pt-BR': 'Prayer potion(4)', es: 'Prayer potion(4)' },
  'Super attack(4)': { 'pt-BR': 'Super attack(4)', es: 'Super attack(4)' },
  'Super strength(4)': { 'pt-BR': 'Super strength(4)', es: 'Super strength(4)' },
  'Super defence(4)': { 'pt-BR': 'Super defence(4)', es: 'Super defence(4)' },
  'You carve the Dramen branch into a glowing Dramen staff! Equip it and enter the Lumbridge Swamp shed to reach Zanaris!': {
    'pt-BR': 'Você esculpe o Dramen branch em um brilhante Dramen staff! Equipe-o e entre na cabana de Lumbridge Swamp para chegar a Zanaris!',
    es: '¡Tallas la Dramen branch en un brillante Dramen staff! ¡Equípalo y entra en la cabaña de Lumbridge Swamp para llegar a Zanaris!',
  },
  'You need a Hammer (or an Anvil) to bind the Draconic visage to your Anti-dragon shield.': {
    'pt-BR': 'Você precisa de um Hammer (ou de uma bigorna) para fundir o Draconic visage ao seu Anti-dragon shield.',
    es: 'Necesitas un Hammer (o un yunque) para unir el Draconic visage a tu Anti-dragon shield.',
  },
  'You forge the legendary Dragonfire shield! (+2,000 Smithing XP)': {
    'pt-BR': 'Você forja o lendário Dragonfire shield! (+2.000 XP de Smithing)',
    es: '¡Forjas el legendario Dragonfire shield! (+2.000 XP de Smithing)',
  },
  'Complete Druidic Ritual for Kaqemeex in Taverley to brew Herblore potions!': {
    'pt-BR': 'Complete Druidic Ritual para Kaqemeex em Taverley para preparar poções de Herblore!',
    es: '¡Completa Druidic Ritual para Kaqemeex en Taverley para preparar pociones de Herblore!',
  },
  'You need a Vial of water to brew that potion!': {
    'pt-BR': 'Você precisa de um Vial of water para preparar essa poção!',
    es: '¡Necesitas un Vial of water para preparar esa poción!',
  },
  'Greetings, traveller! Welcome to the sacred Stone Circle of Guthix.': {
    'pt-BR': 'Saudações, viajante! Bem-vindo ao sagrado Stone Circle of Guthix.',
    es: '¡Saludos, viajero! Bienvenido al sagrado Stone Circle of Guthix.',
  },
  'The dark wizards of Taverley have tainted our ancient altar, and we require a brave soul to aid our Druidic Ritual.': {
    'pt-BR': 'Os magos sombrios de Taverley corromperam nosso antigo altar, e precisamos de uma alma corajosa para ajudar em nosso Druidic Ritual.',
    es: 'Los magos oscuros de Taverley han corrompido nuestro antiguo altar, y necesitamos un alma valiente que nos ayude en nuestro Druidic Ritual.',
  },
  'Will you help us cleanse the circle and unlock the secrets of Herblore?': {
    'pt-BR': 'Você nos ajudará a purificar o círculo e desbloquear os segredos de Herblore?',
    es: '¿Nos ayudarás a purificar el círculo y desbloquear los secretos de Herblore?',
  },
  'Yes, I am ready to aid the Druidic Ritual!': {
    'pt-BR': 'Sim, estou pronto para ajudar no Druidic Ritual!',
    es: '¡Sí, estoy listo para ayudar en el Druidic Ritual!',
  },
  'Guthix bless you! Please speak with my fellow druid Sanfew in Taverley village just south of here.': {
    'pt-BR': 'Guthix abençoe você! Por favor, fale com meu irmão druida Sanfew na vila de Taverley logo ao sul daqui.',
    es: '¡Que Guthix te bendiga! Por favor, habla con mi compañero druida Sanfew en la aldea de Taverley justo al sur de aquí.',
  },
  'He will tell you which four meats must be dipped in the Cauldron of Thunder inside Taverley Dungeon.': {
    'pt-BR': 'Ele dirá quais quatro carnes precisam ser mergulhadas no Cauldron of Thunder dentro de Taverley Dungeon.',
    es: 'Él te dirá qué cuatro carnes deben sumergirse en el Cauldron of Thunder dentro de Taverley Dungeon.',
  },
  'Please visit Sanfew in Taverley south of this circle — he needs four enchanted meats dipped in the Cauldron of Thunder inside Taverley Dungeon!': {
    'pt-BR': 'Por favor, visite Sanfew em Taverley ao sul deste círculo — ele precisa de quatro carnes encantadas mergulhadas no Cauldron of Thunder dentro de Taverley Dungeon!',
    es: '¡Por favor visita a Sanfew en Taverley al sur de este círculo — necesita cuatro carnes encantadas sumergidas en el Cauldron of Thunder dentro de Taverley Dungeon!',
  },
  'Sanfew sent word that the enchanted meats worked marvels — the Stone Circle shines pure once more!': {
    'pt-BR': 'Sanfew avisou que as carnes encantadas fizeram maravilhas — o Stone Circle brilha puro novamente!',
    es: '¡Sanfew avisó que las carnes encantadas hicieron maravillas — el Stone Circle vuelve a brillar puro!',
  },
  'Accept our blessing, 4 Quest Points, 250 Herblore XP, 2 Prayer Potions, and full mastery of Taverley Herblore & Super Potions!': {
    'pt-BR': 'Aceite nossa bênção, 4 Quest Points, 250 XP de Herblore, 2 Prayer Potions e domínio total de Herblore e Super Potions em Taverley!',
    es: '¡Acepta nuestra bendición, 4 Quest Points, 250 XP de Herblore, 2 Prayer Potions y dominio completo de Herblore y Super Potions en Taverley!',
  },
  'Balance be with you, master of the Druidic Ritual! Visit Jatix in Taverley anytime for vials, herbs, and Prayer potions.': {
    'pt-BR': 'Que o equilíbrio esteja com você, mestre do Druidic Ritual! Visite Jatix em Taverley sempre que precisar de frascos, ervas e Prayer potions.',
    es: '¡Que el equilibrio te acompañe, maestro del Druidic Ritual! Visita a Jatix en Taverley cuando necesites frascos, hierbas y Prayer potions.',
  },
  'Greetings! Speak with Kaqemeex at the Stone Circle north of Taverley if you wish to learn the Druidic Ritual.': {
    'pt-BR': 'Saudações! Fale com Kaqemeex no Stone Circle ao norte de Taverley se quiser aprender o Druidic Ritual.',
    es: '¡Saludos! Habla con Kaqemeex en el Stone Circle al norte de Taverley si deseas aprender el Druidic Ritual.',
  },
  'Magnificent! All four crackling meats from the Cauldron of Thunder!': {
    'pt-BR': 'Magnífico! Todas as quatro carnes crepitantes do Cauldron of Thunder!',
    es: '¡Magnífico! ¡Las cuatro carnes chisporroteantes del Cauldron of Thunder!',
  },
  'I shall prepare the purification cauldron at once. Return north to Kaqemeex at the Stone Circle to claim your reward!': {
    'pt-BR': 'Vou preparar o caldeirão de purificação imediatamente. Volte para o norte até Kaqemeex no Stone Circle para receber sua recompensa!',
    es: 'Prepararé el caldero de purificación de inmediato. ¡Regresa al norte con Kaqemeex en el Stone Circle para reclamar tu recompensa!',
  },
  'For the ritual I need four raw meats dipped in the Cauldron of Thunder inside Taverley Dungeon (climb down the ladder SW of Taverley Lake):': {
    'pt-BR': 'Para o ritual, preciso de quatro carnes cruas mergulhadas no Cauldron of Thunder dentro de Taverley Dungeon (desça a escada a sudoeste de Taverley Lake):',
    es: 'Para el ritual necesito cuatro carnes crudas sumergidas en el Cauldron of Thunder dentro de Taverley Dungeon (baja la escalera al suroeste de Taverley Lake):',
  },
  '- Enchanted beef, Enchanted rat meat, Enchanted bear meat, and Enchanted chicken!': {
    'pt-BR': '- Enchanted beef, Enchanted rat meat, Enchanted bear meat e Enchanted chicken!',
    es: '- ¡Enchanted beef, Enchanted rat meat, Enchanted bear meat y Enchanted chicken!',
  },
  'Return to Kaqemeex at the Stone Circle north of Taverley — the ritual is complete!': {
    'pt-BR': 'Volte até Kaqemeex no Stone Circle ao norte de Taverley — o ritual está completo!',
    es: '¡Regresa con Kaqemeex en el Stone Circle al norte de Taverley — el ritual está completo!',
  },
  'May Guthix guide your potion brewing, adventurer!': {
    'pt-BR': 'Que Guthix guie o preparo das suas poções, aventureiro!',
    es: '¡Que Guthix guíe tu preparación de pociones, aventurero!',
  },
  'Oi! Careful where you step, big-folk — you nearly squashed Shamus the Leprechaun!': {
    'pt-BR': 'Ei! Cuidado onde pisa, grandão — quase esmagou Shamus the Leprechaun!',
    es: '¡Oye! Cuidado dónde pisas, grandulón — ¡casi aplastas a Shamus the Leprechaun!',
  },
  'Looking for the fabled Lost City of Zanaris and its Dragon Weapon Market, are ye?': {
    'pt-BR': 'Procurando a lendária Lost City of Zanaris e seu mercado de armas Dragon, não é?',
    es: 'Buscando la legendaria Lost City of Zanaris y su mercado de armas Dragon, ¿verdad?',
  },
  'Want me to tell you the secret of the wooden shed right here in Lumbridge Swamp?': {
    'pt-BR': 'Quer que eu lhe conte o segredo da cabana de madeira bem aqui em Lumbridge Swamp?',
    es: '¿Quieres que te cuente el secreto de la cabaña de madera justo aquí en Lumbridge Swamp?',
  },
  'Yes! Tell me how to enter Zanaris!': {
    'pt-BR': 'Sim! Conte-me como entrar em Zanaris!',
    es: '¡Sí! ¡Dime cómo entrar en Zanaris!',
  },
  'Hehehe! All ye need is a Dramen Staff carved from a pale Dramen Branch!': {
    'pt-BR': 'Hehehe! Tudo o que você precisa é de um Dramen Staff esculpido de um pálido Dramen Branch!',
    es: '¡Jejeje! ¡Todo lo que necesitas es un Dramen Staff tallado de una pálida Dramen Branch!',
  },
  'Find the Dramen Tree, vanquish its Tree Spirit guardian, carve the branch with a Knife, equip your Dramen Staff, and walk right into the Lumbridge Swamp shed!': {
    'pt-BR': 'Encontre a Dramen Tree, derrote seu guardião Tree Spirit, esculpa o galho com uma Knife, equipe seu Dramen Staff e entre direto na cabana de Lumbridge Swamp!',
    es: '¡Encuentra el Dramen Tree, vence a su guardián Tree Spirit, talla la rama con una Knife, equipa tu Dramen Staff y entra directo a la cabaña de Lumbridge Swamp!',
  },
  'Cut a Dramen Branch from a Dramen Tree (defeat its Tree Spirit!), carve it with a Knife into a Dramen Staff, and wield it inside the Lumbridge Swamp shed!': {
    'pt-BR': 'Corte um Dramen Branch de uma Dramen Tree (derrote o Tree Spirit!), esculpa-o com uma Knife em um Dramen Staff e empunhe-o ao entrar na cabana de Lumbridge Swamp!',
    es: '¡Corta una Dramen Branch de un Dramen Tree (derrota a su Tree Spirit!), tállala con una Knife en un Dramen Staff y empúñalo al entrar en la cabaña de Lumbridge Swamp!',
  },
  'Need a quick hand? If you already have a Knife and want to summon the Tree Spirit right here in the swamp, I can call it forth!': {
    'pt-BR': 'Precisa de uma mãozinha? Se você já tem uma Knife e quiser invocar o Tree Spirit aqui mesmo no pântano, posso chamá-lo agora!',
    es: '¿Necesitas una mano? Si ya tienes una Knife y quieres invocar al Tree Spirit aquí mismo en el pantano, ¡puedo llamarlo!',
  },
  'Call forth the Tree Spirit so I can win a Dramen Branch!': {
    'pt-BR': 'Invocar o Tree Spirit para eu conquistar um Dramen Branch!',
    es: '¡Invocar al Tree Spirit para conseguir una Dramen Branch!',
  },
  'I will find the Dramen Tree myself.': {
    'pt-BR': 'Eu mesmo vou encontrar a Dramen Tree.',
    es: 'Encontraré el Dramen Tree por mi cuenta.',
  },
  'Shamus whistles and a fierce Tree Spirit erupts from the swamp roots! Defeat it for a Dramen branch!': {
    'pt-BR': 'Shamus assobia e um feroz Tree Spirit irrompe das raízes do pântano! Derrote-o para obter um Dramen branch!',
    es: '¡Shamus silba y un feroz Tree Spirit brota de las raíces del pantano! ¡Derrótalo para obtener una Dramen branch!',
  },
  'Grand job carving that Dramen Staff! Equip it in your weapon hand and enter the wooden Zanaris Shed right here in Lumbridge Swamp!': {
    'pt-BR': 'Ótimo trabalho esculpindo esse Dramen Staff! Equipe-o na mão da arma e entre na Zanaris Shed de madeira bem aqui em Lumbridge Swamp!',
    es: '¡Gran trabajo tallando ese Dramen Staff! ¡Equípalo en tu mano de arma y entra en la Zanaris Shed de madera justo aquí en Lumbridge Swamp!',
  },
  'Enjoy the moonlit markets of Zanaris and those shiny Dragon weapons, adventurer!': {
    'pt-BR': 'Aproveite os mercados iluminados pelo luar de Zanaris e aquelas armas Dragon reluzentes, aventureiro!',
    es: '¡Disfruta de los mercados a la luz de la luna de Zanaris y esas relucientes armas Dragon, aventurero!',
  },
  'We have been searching Lumbridge Swamp all week for the Lost City of Zanaris!': {
    'pt-BR': 'Estamos procurando pela Lost City of Zanaris em Lumbridge Swamp a semana inteira!',
    es: '¡Llevamos toda la semana buscando la Lost City of Zanaris en Lumbridge Swamp!',
  },
  'Rumour has it a cheeky leprechaun named Shamus hides near the swamp shed and knows the secret to entering!': {
    'pt-BR': 'Corre o boato de que um duende atrevido chamado Shamus se esconde perto da cabana do pântano e conhece o segredo para entrar!',
    es: '¡Corre el rumor de que un duende travieso llamado Shamus se esconde cerca de la cabaña del pantano y conoce el secreto para entrar!',
  },
  'Welcome, brave mortal, to the moonlit Fairy City of Zanaris!': {
    'pt-BR': 'Bem-vindo, bravo mortal, à iluminada Fairy City of Zanaris!',
    es: '¡Bienvenido, valiente mortal, a la iluminada Fairy City of Zanaris!',
  },
  'Few outsiders ever carve a true Dramen Staff and pass through our hidden swamp portal.': {
    'pt-BR': 'Poucos forasteiros já esculpiram um verdadeiro Dramen Staff e atravessaram nosso portal secreto no pântano.',
    es: 'Pocos forasteros logran tallar un verdadero Dramen Staff y cruzar nuestro portal oculto del pantano.',
  },
  'Accept 3 Quest Points and permanent access to the Zanaris Dragon Market — Dragon Longswords, Daggers(p++), Battleaxes, Scimitars & more!': {
    'pt-BR': 'Aceite 3 Quest Points e acesso permanente ao Zanaris Dragon Market — Dragon Longswords, Daggers(p++), Battleaxes, Scimitars e muito mais!',
    es: '¡Acepta 3 Quest Points y acceso permanente al Zanaris Dragon Market — Dragon Longswords, Daggers(p++), Battleaxes, Scimitars y mucho más!',
  },
  'Welcome to the Zanaris Dragon Market! Would you like to browse our finest Dragon weapons & gear?': {
    'pt-BR': 'Bem-vindo ao Zanaris Dragon Market! Gostaria de ver nossas melhores armas e equipamentos Dragon?',
    es: '¡Bienvenido al Zanaris Dragon Market! ¿Te gustaría ver nuestras mejores armas y equipo Dragon?',
  },
  'Yes, show me the Zanaris Dragon Market!': {
    'pt-BR': 'Sim, mostre-me o Zanaris Dragon Market!',
    es: '¡Sí, muéstrame el Zanaris Dragon Market!',
  },
  'Just looking around Zanaris.': {
    'pt-BR': 'Só dando uma olhada em Zanaris.',
    es: 'Solo echando un vistazo por Zanaris.',
  },
  "Welcome to the Burthorpe Warriors' Guild Cyclops Arena!": {
    'pt-BR': "Bem-vindo à arena de Cyclops da Burthorpe Warriors' Guild!",
    es: "¡Bienvenido a la arena de Cyclops de la Burthorpe Warriors' Guild!",
  },
  'Slay the Cyclopes right here on this floor to win off-hand Defenders — climbing sequentially from Bronze all the way to the legendary Dragon Defender!': {
    'pt-BR': 'Derrote os Cyclopes bem aqui neste andar para conquistar Defenders de mão secundária — subindo em sequência de Bronze até o lendário Dragon Defender!',
    es: '¡Derrota a los Cyclopes justo aquí en este piso para ganar Defenders de mano secundaria — ascendiendo en secuencia desde Bronze hasta el legendario Dragon Defender!',
  },
  "Ready to accept the Warriors' Guild Defender Trial?": {
    'pt-BR': "Pronto para aceitar o Desafio dos Defenders da Warriors' Guild?",
    es: "¿Listo para aceptar la Prueba de Defenders de la Warriors' Guild?",
  },
  'Yes! I will claim my Defenders from the Cyclopes!': {
    'pt-BR': 'Sim! Vou conquistar meus Defenders dos Cyclopes!',
    es: '¡Sí! ¡Conseguiré mis Defenders de los Cyclopes!',
  },
  'Not yet.': {
    'pt-BR': 'Ainda não.',
    es: 'Todavía no.',
  },
  'Return to me once you have claimed a Defender from the Cyclopes!': {
    'pt-BR': 'Volte para mim assim que conquistar um Defender dos Cyclopes!',
    es: '¡Vuelve conmigo en cuanto obtengas un Defender de los Cyclopes!',
  },
  'Look, Kamfreena — I claimed a Defender from the Cyclopes!': {
    'pt-BR': 'Veja, Kamfreena — eu conquistei um Defender dos Cyclopes!',
    es: '¡Mira, Kamfreena — obtuve un Defender de los Cyclopes!',
  },
  "Splendid martial prowess! You have earned your Warriors' Guild Commendation, 1 Quest Point, and 2,500 Attack & Strength XP!": {
    'pt-BR': "Proeza marcial esplêndida! Você ganhou sua condecoração da Warriors' Guild, 1 Quest Point e 2.500 XP de Attack e Strength!",
    es: "¡Espléndida destreza marcial! ¡Has ganado tu condecoración de la Warriors' Guild, 1 Quest Point y 2.500 XP de Attack y Strength!",
  },
  "Welcome to Jatix's Herblore Shop in Taverley! Need vials, herbs, or Prayer potions?": {
    'pt-BR': "Bem-vindo à Jatix's Herblore Shop em Taverley! Precisa de frascos, ervas ou Prayer potions?",
    es: "¡Bienvenido a Jatix's Herblore Shop en Taverley! ¿Necesitas frascos, hierbas o Prayer potions?",
  },
  'Yes, let me see your Herblore supplies!': {
    'pt-BR': 'Sim, deixe-me ver seus suprimentos de Herblore!',
    es: '¡Sí, déjame ver tus suministros de Herblore!',
  },
  "Welcome to the Warriors' Guild Supplies! Stock up on Sharks, Super Potions, and Brews!": {
    'pt-BR': "Bem-vindo aos suprimentos da Warriors' Guild! Abasteça-se de Sharks, Super Potions e Brews!",
    es: "¡Bienvenido a los suministros de la Warriors' Guild! ¡Abastécete de Sharks, Super Potions y Brews!",
  },
  'Yes, show me your combat supplies!': {
    'pt-BR': 'Sim, mostre-me seus suprimentos de combate!',
    es: '¡Sí, muéstrame tus suministros de combate!',
  },

  // =========================================================================
  // 9. WAVE 6 ENDGAME (GOD WARS, TZTOK-JAD, SLAYER, GODSWORDS) (607–647 + WARCRIES)
  // =========================================================================
  'A Bandos godsword Warstrike shatters your Defence!': {
    'pt-BR': 'O Warstrike de uma Bandos godsword estilhaça sua Defence!',
    es: '¡El Warstrike de una Bandos godsword hace añicos tu Defence!',
  },
  "You have been frozen solid by Zamorak's Ice Cleave!": {
    'pt-BR': 'Você foi congelado pelo Ice Cleave de Zamorak!',
    es: '¡Has quedado congelado por el Ice Cleave de Zamorak!',
  },
  'Death to our enemies!': {
    'pt-BR': 'Morte aos nossos inimigos!',
    es: '¡Muerte a nuestros enemigos!',
  },
  'Break their bones!': {
    'pt-BR': 'Quebrem os ossos deles!',
    es: '¡Rompedles los huesos!',
  },
  'For the glory of Bandos!': {
    'pt-BR': 'Pela glória de Bandos!',
    es: '¡Por la gloria de Bandos!',
  },
  'Split their skulls!': {
    'pt-BR': 'Rachai seus crânios!',
    es: '¡Partidles el cráneo!',
  },
  '*SLAMS FRONT LEGS — RANGED!*': {
    'pt-BR': '*BATE AS PATAS DIANTEIRAS — RANGED!*',
    es: '*¡GOLPEA CON PATAS DELANTERAS — RANGED!*',
  },
  'TzTok-Jad slams his front legs — RANGED attack incoming! Use Protect from Missiles!': {
    'pt-BR': 'TzTok-Jad bate as patas dianteiras — ataque RANGED a caminho! Use Protect from Missiles!',
    es: '¡TzTok-Jad golpea con sus patas delanteras — ataque RANGED entrante! ¡Usa Protect from Missiles!',
  },
  '*REARS UP IN FIRE — MAGIC!*': {
    'pt-BR': '*ERGUE-SE EM CHAMAS — MAGIC!*',
    es: '*¡SE ALZA EN LLAMAS — MAGIC!*',
  },
  'TzTok-Jad rears up with molten fire — MAGIC attack incoming! Use Protect from Magic!': {
    'pt-BR': 'TzTok-Jad se ergue com fogo derretido — ataque MAGIC a caminho! Use Protect from Magic!',
    es: '¡TzTok-Jad se alza con fuego fundido — ataque MAGIC entrante! ¡Usa Protect from Magic!',
  },
  "Your Protect from Missiles deflects General Graardor's shockwave!": {
    'pt-BR': 'Seu Protect from Missiles desvia a onda de choque de General Graardor!',
    es: '¡Tu Protect from Missiles desvía la onda de choque de General Graardor!',
  },
  'General Graardor slams the ground with a thunderous ranged shockwave!': {
    'pt-BR': 'General Graardor golpeia o chão com uma trovejante onda de choque à distância!',
    es: '¡General Graardor golpea el suelo con una atronadora onda de choque a distancia!',
  },
  'Hill giants': { 'pt-BR': 'Hill giants', es: 'Hill giants' },
  'Moss giants': { 'pt-BR': 'Moss giants', es: 'Moss giants' },
  'Lesser demons': { 'pt-BR': 'Lesser demons', es: 'Lesser demons' },
  'Blue dragons': { 'pt-BR': 'Blue dragons', es: 'Blue dragons' },
  Hellhounds: { 'pt-BR': 'Hellhounds', es: 'Hellhounds' },
  'Black demons': { 'pt-BR': 'Black demons', es: 'Black demons' },
  Gargoyles: { 'pt-BR': 'Gargoyles', es: 'Gargoyles' },
  'Abyssal demons': { 'pt-BR': 'Abyssal demons', es: 'Abyssal demons' },
  'King Black Dragons': { 'pt-BR': 'King Black Dragons', es: 'King Black Dragons' },
  'Edgeville Dungeon (Brass Key hut west of Varrock)': {
    'pt-BR': 'Edgeville Dungeon (cabana da Brass Key a oeste de Varrock)',
    es: 'Edgeville Dungeon (cabaña de la Brass Key al oeste de Varrock)',
  },
  'Varrock Sewers or Crandor Island': {
    'pt-BR': 'Varrock Sewers ou Crandor Island',
    es: 'Varrock Sewers o Crandor Island',
  },
  'Karamja Volcano Dungeon': {
    'pt-BR': 'Karamja Volcano Dungeon',
    es: 'Karamja Volcano Dungeon',
  },
  'Taverley Dungeon (bring an Anti-dragon shield!)': {
    'pt-BR': 'Taverley Dungeon (leve um Anti-dragon shield!)',
    es: 'Taverley Dungeon (¡lleva un Anti-dragon shield!)',
  },
  'Taverley Dungeon Wing 3': {
    'pt-BR': 'Taverley Dungeon Ala 3',
    es: 'Taverley Dungeon Ala 3',
  },
  'Taverley Dungeon Wing 4': {
    'pt-BR': 'Taverley Dungeon Ala 4',
    es: 'Taverley Dungeon Ala 4',
  },
  'Morytania Slayer Tower (east of Paterdomus)': {
    'pt-BR': 'Morytania Slayer Tower (a leste de Paterdomus)',
    es: 'Morytania Slayer Tower (al este de Paterdomus)',
  },
  'KBD Lair via Wilderness Lava Maze lever': {
    'pt-BR': 'KBD Lair pela alavanca do Wilderness Lava Maze',
    es: 'KBD Lair mediante la palanca del Wilderness Lava Maze',
  },
  'You have defeated TzTok-Jad! Claim your Fire cape & Tokkul from the volcanic floor!': {
    'pt-BR': 'Você derrotou TzTok-Jad! Pegue sua Fire cape e Tokkul no chão vulcânico!',
    es: '¡Has derrotado a TzTok-Jad! ¡Reclama tu Fire cape y Tokkul del suelo volcánico!',
  },
  'The Bandos Altar teleports you safely back atop Ice Mountain!': {
    'pt-BR': 'O Bandos Altar teleporta você em segurança de volta ao topo de Ice Mountain!',
    es: '¡El Bandos Altar te teletransporta a salvo de regreso a la cima de Ice Mountain!',
  },
  'You kneel before the God Wars Altar! Your Hitpoints and Prayer are fully restored (+2 Prayer boost)!': {
    'pt-BR': 'Você se ajoelha diante do God Wars Altar! Seus Hitpoints e Prayer são totalmente restaurados (+2 de bônus de Prayer)!',
    es: '¡Te arrodillas ante el God Wars Altar! ¡Tus Hitpoints y Prayer se restauran por completo (+2 de bonificación de Prayer)!',
  },
  'Superheated obsidian magma surges from the vent. Stay sharp — TzTok-Jad telegraphs every Ranged stomp and Magic fireball!': {
    'pt-BR': 'Magma de obsidiana superaquecido jorra da fenda. Fique atento — TzTok-Jad sinaliza cada pisão Ranged e bola de fogo Magic!',
    es: 'Magma de obsidiana sobrecalentado brota de la grieta. Mantente alerta — ¡TzTok-Jad telegrafía cada pisotón Ranged y bola de fuego Magic!',
  },
  'You entwine the venomous Whip vine around your Abyssal whip, creating a lethal Abyssal tentacle!': {
    'pt-BR': 'Você entrelaça a venenosa Whip vine em seu Abyssal whip, criando um letal Abyssal tentacle!',
    es: '¡Entrelazas la venenosa Whip vine alrededor de tu Abyssal whip, creando un letal Abyssal tentacle!',
  },
  'Greetings, warrior! I am Vannaka, Master of Slayer.': {
    'pt-BR': 'Saudações, guerreiro! Eu sou Vannaka, Mestre de Slayer.',
    es: '¡Saludos, guerrero! Soy Vannaka, Maestro de Slayer.',
  },
  'Remind me of my Slayer task!': {
    'pt-BR': 'Lembre-me da minha tarefa de Slayer!',
    es: '¡Recuérdame mi tarea de Slayer!',
  },
  'Give me a new Slayer assignment!': {
    'pt-BR': 'Dê-me uma nova tarefa de Slayer!',
    es: '¡Dame una nueva tarea de Slayer!',
  },
  'Cancel & assign me a different Slayer task!': {
    'pt-BR': 'Cancelar e me atribuir uma tarefa de Slayer diferente!',
    es: '¡Cancelar y asignarme una tarea de Slayer diferente!',
  },
  'Open Slayer Rewards & Equipment Shop!': {
    'pt-BR': 'Abrir loja de recompensas e equipamentos de Slayer!',
    es: '¡Abrir tienda de recompensas y equipo de Slayer!',
  },
  'JalYt! Welcome to the molten heart of the TzHaar Fight Cave!': {
    'pt-BR': 'JalYt! Bem-vindo ao coração flamejante da TzHaar Fight Cave!',
    es: '¡JalYt! ¡Bienvenido al corazón fundido de la TzHaar Fight Cave!',
  },
  'Defeat TzTok-Jad (Level 702) right ahead to earn the legendary Fire Cape & Tokkul! Watch his telegraphs: front-leg slam = Protect from Missiles, fiery rear-up = Protect from Magic!': {
    'pt-BR': 'Derrote TzTok-Jad (Nível 702) logo à frente para conquistar a lendária Fire Cape e Tokkul! Observe os sinais dele: pisão com patas dianteiras = Protect from Missiles, erguer-se em chamas = Protect from Magic!',
    es: '¡Derrota a TzTok-Jad (Nivel 702) justo adelante para ganar la legendaria Fire Cape y Tokkul! Observa sus señales: golpe de patas delanteras = Protect from Missiles, alzarse en llamas = Protect from Magic!',
  },
  'Browse the TzHaar Obsidian Armoury & Boss Supplies!': {
    'pt-BR': 'Ver o Arsenal de Obsidiana TzHaar e suprimentos de chefe!',
    es: '¡Ver la Armería de Obsidiana TzHaar y suministros de jefe!',
  },
  'Challenge TzTok-Jad right now!': {
    'pt-BR': 'Desafiar TzTok-Jad agora mesmo!',
    es: '¡Desafiar a TzTok-Jad ahora mismo!',
  },
  'I am ready to fight!': {
    'pt-BR': 'Estou pronto para lutar!',
    es: '¡Estoy listo para luchar!',
  },
  'TzTok-Jad awaits in the volcanic center! Keep Protect from Missiles & Magic hotkeys ready!': {
    'pt-BR': 'TzTok-Jad aguarda no centro vulcânico! Deixe os atalhos de Protect from Missiles e Magic prontos!',
    es: '¡TzTok-Jad espera en el centro volcánico! ¡Ten listos los atajos de Protect from Missiles y Magic!',
  },
};

// =========================================================================
// DYNAMIC TEMPLATE HELPERS & PATTERN_RULES (ALL 86 USER-FACING TEMPLATES!)
// =========================================================================

const DIR_MAP: Record<string, { 'pt-BR': string; es: string }> = {
  north: { 'pt-BR': 'norte', es: 'norte' },
  south: { 'pt-BR': 'sul', es: 'sur' },
  east: { 'pt-BR': 'leste', es: 'este' },
  west: { 'pt-BR': 'oeste', es: 'oeste' },
  'north-east': { 'pt-BR': 'nordeste', es: 'noreste' },
  northeast: { 'pt-BR': 'nordeste', es: 'noreste' },
  'north-west': { 'pt-BR': 'noroeste', es: 'noroeste' },
  northwest: { 'pt-BR': 'noroeste', es: 'noroeste' },
  'south-east': { 'pt-BR': 'sudeste', es: 'sureste' },
  southeast: { 'pt-BR': 'sudeste', es: 'sureste' },
  'south-west': { 'pt-BR': 'sudoeste', es: 'suroeste' },
  southwest: { 'pt-BR': 'sudoeste', es: 'suroeste' },
};

const BREATH_MAP: Record<string, { 'pt-BR': string; es: string }> = {
  fiery: { 'pt-BR': 'flamejante', es: 'ardiente' },
  fire: { 'pt-BR': 'de fogo', es: 'de fuego' },
  icy: { 'pt-BR': 'gélido', es: 'gélido' },
  ice: { 'pt-BR': 'de gelo', es: 'de hielo' },
  freezing: { 'pt-BR': 'congelante', es: 'helado' },
  shocking: { 'pt-BR': 'elétrico', es: 'eléctrico' },
  shock: { 'pt-BR': 'elétrico', es: 'eléctrico' },
  poisonous: { 'pt-BR': 'venenoso', es: 'venenoso' },
  poison: { 'pt-BR': 'venenoso', es: 'venenoso' },
  toxic: { 'pt-BR': 'tóxico', es: 'tóxico' },
  dragonfire: { 'pt-BR': 'de fogo dracônico', es: 'de fuego dracónico' },
};

function tDir(lang: 'pt-BR' | 'es', raw: string): string {
  return DIR_MAP[raw.toLowerCase()]?.[lang] ?? raw;
}

function tBreath(lang: 'pt-BR' | 'es', raw: string): string {
  return BREATH_MAP[raw.toLowerCase()]?.[lang] ?? raw;
}

function tExactOrKeep(lang: 'pt-BR' | 'es', raw: string): string {
  return EXACT_MAP[raw.trim()]?.[lang] ?? raw;
}

function tDownUp(lang: 'pt-BR' | 'es', raw: string): string {
  if (raw.toLowerCase() === 'down') return lang === 'pt-BR' ? 'para baixo' : 'hacia abajo';
  return lang === 'pt-BR' ? 'para cima' : 'hacia arriba';
}

export const PATTERN_RULES: PatternTranslationRule[] = [
  // T01: Woodcutting level for canoe
  {
    pattern: /^You need level (\d+) Woodcutting to make a (.+)\.$/,
    'pt-BR': 'Você precisa de nível $1 de Woodcutting para construir uma $2.',
    es: 'Necesitas nivel $1 de Woodcutting para construir una $2.',
  },
  // T02: Canoe max distance
  {
    pattern: /^A (.+) can only travel up to (\d+) station\(s\) along the River Lum\.$/,
    'pt-BR': 'Uma $1 só pode viajar até $2 estação(ões) pelo River Lum.',
    es: 'Una $1 solo puede viajar hasta $2 estación(es) por el River Lum.',
  },
  // T03: Canoe carve & paddle
  {
    pattern: /^You carve a (.+) \(\+(\d+) Woodcutting XP\) and paddle along the River Lum to (.+)!$/,
    'pt-BR': 'Você esculpe uma $1 (+$2 XP de Woodcutting) e rema pelo River Lum até $3!',
    es: '¡Tallas una $1 (+$2 XP de Woodcutting) y remas por el River Lum hasta $3!',
  },
  // T04: Chronicle teleport
  {
    pattern: /^You open the Chronicle and teleport south of the Champions' Guild! \((\d+) charges left\)$/,
    'pt-BR': "Você abre o Chronicle e se teleporta ao sul da Champions' Guild! ($1 cargas restantes)",
    es: "¡Abres el Chronicle y te teletransportas al sur de la Champions' Guild! ($1 cargas restantes)",
  },
  // T05: Skull sceptre teleport
  {
    pattern: /^The Skull sceptre teleports you to Barbarian Village! \((\d+) charges remaining\)$/,
    'pt-BR': 'O Skull sceptre teleporta você para Barbarian Village! ($1 cargas restantes)',
    es: '¡El Skull sceptre te teletransporta a Barbarian Village! ($1 cargas restantes)',
  },
  // T06: Antique lamp option label
  {
    pattern: /^([A-Za-z]+) \(\+300 XP\)$/,
    'pt-BR': '$1 (+300 XP)',
    es: '$1 (+300 XP)',
  },
  // T08: Antique lamp vanish
  {
    pattern: /^The Antique lamp vanishes in golden light! \(\+300 (.+) XP\)$/,
    'pt-BR': 'A Antique lamp desaparece em luz dourada! (+300 XP de $1)',
    es: '¡La Antique lamp se desvanece en luz dorada! (+300 XP de $1)',
  },
  // T09: Makeover cost check
  {
    pattern: /^You need ([\d,]+) coins for that makeover service\.$/,
    'pt-BR': 'Você precisa de $1 moedas para esse serviço de transformação.',
    es: 'Necesitas $1 monedas para ese servicio de cambio de aspecto.',
  },
  // T10: Makeover complete
  {
    pattern: /^Makeover complete! You paid ([\d,]+) coins\.$/,
    'pt-BR': 'Transformação concluída! Você pagou $1 moedas.',
    es: '¡Cambio de aspecto completado! Pagaste $1 monedas.',
  },
  // T11: Prince Ali missing disguise items
  {
    pattern: /^I still need: (.+) to escape safely!$/,
    'pt-BR': 'Ainda preciso de: $1 para escapar em segurança!',
    es: '¡Todavía necesito: $1 para escapar a salvo!',
  },
  // T12: Black Knights' Fortress QP check
  {
    pattern: /^You currently hold (\d+) QP\. Return once you have earned 12 Quest Points!$/,
    'pt-BR': 'Você possui atualmente $1 QP. Volte quando conquistar 12 Quest Points!',
    es: 'Actualmente tienes $1 QP. ¡Regresa cuando hayas ganado 12 Quest Points!',
  },
  // T13: Witch's Potion missing ingredients
  {
    pattern: /^Bring me all four ingredients: (.+)\.$/,
    'pt-BR': 'Traga-me todos os quatro ingredientes: $1.',
    es: 'Tráeme los cuatro ingredientes: $1.',
  },
  // T14: Luthas greeting + banana counter
  {
    pattern: /^Hello! Looking for work\? Pack 10 Bananas into my shipping crate outside for 30 coins! \((\d+)\/10 packed\)$/,
    'pt-BR': 'Olá! Procurando trabalho? Coloque 10 Bananas na minha caixa de despacho lá fora por 30 moedas! ($1/10 embaladas)',
    es: '¡Hola! ¿Buscas trabajo? ¡Empaca 10 Bananas en mi caja de envío afuera por 30 monedas! ($1/10 empacadas)',
  },
  // T15: Luthas pack banana(s)
  {
    pattern: /^You pack (\d+) banana\(s\) into Luthas's crate \((\d+)\/10\)\.$/,
    'pt-BR': 'Você coloca $1 banana(s) na caixa de Luthas ($2/10).',
    es: 'Empacas $1 banana(s) en la caja de Luthas ($2/10).',
  },
  // T17: Corsair Curse clues counter
  {
    pattern: /^Investigate my crew around Corsair Cove \(Arsen, Colin, Gnocci, and Ithoi\) to uncover the truth! \((\d+)\/4 clues\)$/,
    'pt-BR': 'Investigue minha tripulação por Corsair Cove (Arsen, Colin, Gnocci e Ithoi) para descobrir a verdade! ($1/4 pistas)',
    es: '¡Investiga a mi tripulación en Corsair Cove (Arsen, Colin, Gnocci e Ithoi) para descubrir la verdad! ($1/4 pistas)',
  },
  // T18: Corsair Curse clue logged
  {
    pattern: /^Clue logged from (.+)! Report to Captain Tock when ready\.$/,
    'pt-BR': 'Pista registrada de $1! Relate a Captain Tock quando estiver pronto.',
    es: '¡Pista registrada de $1! Informa a Captain Tock cuando estés listo.',
  },
  // T19: Below Ice Mountain QP check
  {
    pattern: /^I only recruit experienced adventurers with at least 16 Quest Points \(you have (\d+) QP\)\.$/,
    'pt-BR': 'Só recruto aventureiros experientes com pelo menos 16 Quest Points (você tem $1 QP).',
    es: 'Solo recluto aventureros con experiencia y al menos 16 Quest Points (tienes $1 QP).',
  },
  // T20: Below Ice Mountain remaining recruits
  {
    pattern: /^We still need to recruit: (.+)\.$/,
    'pt-BR': 'Ainda precisamos recrutar: $1.',
    es: 'Todavía debemos reclutar a: $1.',
  },
  // T21: Shipping crate search (with or without rum)
  {
    pattern: /^The shipping crate contains (\d+)\/10 bananas( \(with a bottle of Karamjan rum hidden underneath!\)|\.)/,
    'pt-BR': (_m, packed, tail) =>
      tail.includes('Karamjan')
        ? `A caixa de despacho contém ${packed}/10 bananas (com uma garrafa de Karamjan rum escondida por baixo!).`
        : `A caixa de despacho contém ${packed}/10 bananas.`,
    es: (_m, packed, tail) =>
      tail.includes('Karamjan')
        ? `La caja de envío contiene ${packed}/10 bananas (¡con una botella de Karamjan rum escondida debajo!).`
        : `La caja de envío contiene ${packed}/10 bananas.`,
  },
  // T22: Crate full (with or without hidden Karamjan rum)
  {
    pattern: /^The crate is full \(10\/10 bananas( \+ hidden Karamjan rum)?\)! Speak to Luthas to ship it to Port Sarim!$/,
    'pt-BR': (_m, rum) =>
      `A caixa está cheia (10/10 bananas${rum ? ' + Karamjan rum escondido' : ''})! Fale com Luthas para despachá-la para Port Sarim!`,
    es: (_m, rum) =>
      `¡La caja está llena (10/10 bananas${rum ? ' + Karamjan rum escondido' : ''})! ¡Habla con Luthas para enviarla a Port Sarim!`,
  },
  // T23: Pack shipping crate (with or without hidden Karamjan rum)
  {
    pattern: /^You pack the shipping crate \((\d+)\/10 bananas( \+ hidden Karamjan rum)?\)\.$/,
    'pt-BR': (_m, packed, rum) =>
      `Você arruma a caixa de despacho (${packed}/10 bananas${rum ? ' + Karamjan rum escondido' : ''}).`,
    es: (_m, packed, rum) =>
      `Empacas la caja de envío (${packed}/10 bananas${rum ? ' + Karamjan rum escondido' : ''}).`,
  },
  // T24: Crate holds X/10 bananas
  {
    pattern: /^The crate holds (\d+)\/10 bananas\. Pick bananas from the plantation or use Karamjan rum on it!$/,
    'pt-BR': 'A caixa contém $1/10 bananas. Colha bananas da plantação ou use Karamjan rum nela!',
    es: 'La caja tiene $1/10 bananas. ¡Recoge bananas de la plantación o usa Karamjan rum en ella!',
  },
  // T25: Wilderness Obelisk teleport
  {
    pattern: /^Ancient Wilderness magic surges through the obelisk — you teleport to the Level (\d+) Wilderness Obelisk!$/,
    'pt-BR': 'Magia ancestral da Wilderness percorre o obelisco — você se teleporta para o Wilderness Obelisk de nível $1!',
    es: '¡Magia ancestral de la Wilderness recorre el obelisco — te teletransportas al Wilderness Obelisk de nivel $1!',
  },
  // T26: Muddy Chest cooldown
  {
    pattern: /^The Muddy Chest is still resetting \((\d+)s remaining, or unlock instantly with a Brass\/Dusty key\)\.$/,
    'pt-BR': 'O Muddy Chest ainda está reiniciando ($1s restantes, ou destranque na hora com uma Brass/Dusty key).',
    es: 'El Muddy Chest aún se está reiniciando ($1s restantes, o ábrelo al instante con una Brass/Dusty key).',
  },
  // T27: Ernest Lever bookcase gears
  {
    pattern: /^You pull Lever ([A-Z]) (down|up)\. Hidden gears grind behind the Draynor Manor bookcase, echoing into the basement puzzle below!$/,
    'pt-BR': (_m, letter, dir) =>
      `Você puxa a Lever ${letter} ${tDownUp('pt-BR', dir)}. Engrenagens ocultas rangem atrás da estante de Draynor Manor, ecoando no enigma do porão abaixo!`,
    es: (_m, letter, dir) =>
      `Accionas la Lever ${letter} ${tDownUp('es', dir)}. Engranajes ocultos crujen tras la estantería de Draynor Manor, ¡resonando en el acertijo del sótano abajo!`,
  },
  // T28: Ernest Lever basement gates
  {
    pattern: /^You pull Lever ([A-Z]) (down|up)\. Heavy gates clank in Draynor Manor Basement!$/,
    'pt-BR': (_m, letter, dir) =>
      `Você puxa a Lever ${letter} ${tDownUp('pt-BR', dir)}. Portões pesados batem em Draynor Manor Basement!`,
    es: (_m, letter, dir) =>
      `Accionas la Lever ${letter} ${tDownUp('es', dir)}. ¡Pesadas puertas resuenan en Draynor Manor Basement!`,
  },
  // T29: Pack single banana into crate
  {
    pattern: /^You pack a banana into the crate \((\d+)\/10\)\.$/,
    'pt-BR': 'Você coloca uma banana na caixa ($1/10).',
    es: 'Empacas una banana en la caja ($1/10).',
  },
  // T30: Fill water containers
  {
    pattern: /^You fill (\d+) (.+?) with fresh water\.$/,
    'pt-BR': 'Você enche $1 $2 com água fresca.',
    es: 'Llenas $1 $2 con agua fresca.',
  },
  // T31: Bind RC Tiara
  {
    pattern: /^You bind the power of the (.+) altar into a gleaming (.+) tiara! \(\+(\d+) RC XP\)$/,
    'pt-BR': 'Você vincula o poder do altar de $1 em uma reluzente $2 tiara! (+$3 XP de Runecrafting)',
    es: '¡Vinculas el poder del altar de $1 en una reluciente $2 tiara! (+$3 XP de Runecrafting)',
  },
  // T32: Charge Chronicle
  {
    pattern: /^You charge your Chronicle with (\d+) Teleport card\(s\) \(total: ([\d,]+)\/1,000 charges\)\.$/,
    'pt-BR': 'Você carrega seu Chronicle com $1 Teleport card(s) (total: $2/1.000 cargas).',
    es: 'Cargas tu Chronicle con $1 Teleport card(s) (total: $2/1.000 cargas).',
  },
  // T33: Dye cape
  {
    pattern: /^You dye the cape into a (.+)!$/,
    'pt-BR': 'Você tinge a capa em uma $1!',
    es: '¡Tiñes la capa en una $1!',
  },
  // T34: String amulet/symbol
  {
    pattern: /^You string the (.+) with wool\.$/,
    'pt-BR': 'Você amarra o $1 com lã.',
    es: 'Ensartas el $1 con lana.',
  },
  // T35: Mix flour and water into dough
  {
    pattern: /^You mix the flour and water into (.+)\.$/,
    'pt-BR': 'Você mistura a farinha e a água para fazer $1.',
    es: 'Mezclas la harina y el agua para hacer $1.',
  },
  // T36: X Marks the Spot clue hint
  {
    pattern: /^\[X Marks the Spot\] (.+)$/,
    'pt-BR': (_m, hint) => `[X Marks the Spot] ${tExactOrKeep('pt-BR', hint)}`,
    es: (_m, hint) => `[X Marks the Spot] ${tExactOrKeep('es', hint)}`,
  },
  // T37: Rare Skull sceptre piece drop
  {
    pattern: /^A rare (.+) drops to the floor!$/,
    'pt-BR': 'Um raro $1 cai no chão!',
    es: '¡Un raro $1 cae al suelo!',
  },
  // T38: Quest Point(s) reward label
  {
    pattern: /^(\d+) Quest Points?$/,
    'pt-BR': '$1 Quest Point(s)',
    es: '$1 Quest Point(s)',
  },
  // T39: Skill XP reward label
  {
    pattern: /^([\d,]+) ([A-Za-z]+) XP$/,
    'pt-BR': '$1 XP de $2',
    es: '$1 XP de $2',
  },
  // T40/T41: Qty x Item label
  {
    pattern: /^([\d,]+)x (.+)$/,
    'pt-BR': '$1x $2',
    es: '$1x $2',
  },
  // T42: Quest completion banner chat
  {
    pattern: /^Congratulations! You have completed (.+)! \((.+)\)$/,
    'pt-BR': 'Parabéns! Você concluiu $1! ($2)',
    es: '¡Felicidades! ¡Has completado $1! ($2)',
  },
  // T43: Dragon battleaxe Rampage
  {
    pattern: /^You unleash Rampage! Your Strength surges to (\d+)\/(\d+)!$/,
    'pt-BR': 'Você libera Rampage! Sua Strength dispara para $1/$2!',
    es: '¡Desatas Rampage! ¡Tu Strength sube a $1/$2!',
  },
  // T44: Dragon scimitar Sever
  {
    pattern: /^Your Sever slices through (.+)'s protection prayers for 5 seconds!$/,
    'pt-BR': 'Seu Sever corta as orações de proteção de $1 por 5 segundos!',
    es: '¡Tu Sever atraviesa las plegarias de protección de $1 durante 5 segundos!',
  },
  // T45: KBD breath absorbed
  {
    pattern: /^Your (Dragonfire shield|Anti-dragon shield) absorbs most of the King Black Dragon's (.+) breath!$/,
    'pt-BR': (_m, shield, breath) =>
      `Seu ${shield} absorve a maior parte do sopro ${tBreath('pt-BR', breath)} do King Black Dragon!`,
    es: (_m, shield, breath) =>
      `¡Tu ${shield} absorbe la mayor parte del aliento ${tBreath('es', breath)} del King Black Dragon!`,
  },
  // T46: KBD breath scorched
  {
    pattern: /^You are scorched by the King Black Dragon's (.+) breath! \(Equip an Anti-dragon or Dragonfire shield!\)$/,
    'pt-BR': (_m, breath) =>
      `Você é queimado pelo sopro ${tBreath('pt-BR', breath)} do King Black Dragon! (Equipe um Anti-dragon ou Dragonfire shield!)`,
    es: (_m, breath) =>
      `¡Te abrasa el aliento ${tBreath('es', breath)} del King Black Dragon! (¡Equipa un Anti-dragon o Dragonfire shield!)`,
  },
  // T47: Giant Mole burrow direction
  {
    pattern: /^The Giant Mole dives underground and burrows to the (.+)!$/,
    'pt-BR': (_m, dir) => `A Giant Mole mergulha no subsolo e escava para o ${tDir('pt-BR', dir)}!`,
    es: (_m, dir) => `¡La Giant Mole se sumerge bajo tierra y excava hacia el ${tDir('es', dir)}!`,
  },
  // T48: Cyclops Defender drop
  {
    pattern: /^The Cyclops dropped a gleaming (.+)! Pick it up and keep climbing the Defender ladder!$/,
    'pt-BR': 'O Cyclops derrubou um reluzente $1! Pegue-o e continue subindo na sequência de Defenders!',
    es: '¡El Cyclops soltó un reluciente $1! ¡Recógelo y sigue subiendo en la escala de Defenders!',
  },
  // T49: Barrows Brother vanquished
  {
    pattern: /^You vanquished (.+)! \((\d+)\/6 Barrows Brothers defeated — loot the central Barrows Reward Chest!\)$/,
    'pt-BR': 'Você derrotou $1! ($2/6 Barrows Brothers derrotados — saqueie o Barrows Reward Chest central!)',
    es: '¡Has vencido a $1! ($2/6 Barrows Brothers derrotados — ¡saquea el Barrows Reward Chest central!)',
  },
  // T50: Barrows tomb already defeated
  {
    pattern: /^This tomb is empty — you have already defeated (.+) on this run!$/,
    'pt-BR': 'Esta tumba está vazia — você já derrotou $1 nesta rodada!',
    es: 'Esta tumba está vacía — ¡ya derrotaste a $1 en esta incursión!',
  },
  // T51: Barrows brother already risen
  {
    pattern: /^(.+) is already risen and glaring right at you!$/,
    'pt-BR': '$1 já se ergueu e está encarando diretamente você!',
    es: '¡$1 ya se ha alzado y te mira fijamente!',
  },
  // T52: Barrows brother rises
  {
    pattern: /^(.+) rises from the ancient sarcophagus!$/,
    'pt-BR': '$1 ergue-se do antigo sarcófago!',
    es: '¡$1 se alza del antiguo sarcófago!',
  },
  // T53–T56: Barrows loot counters (standalone)
  {
    pattern: /^([\d,]+) Coins$/,
    'pt-BR': '$1 Coins',
    es: '$1 Coins',
  },
  {
    pattern: /^(\d+) Death runes$/,
    'pt-BR': '$1 Death runes',
    es: '$1 Death runes',
  },
  {
    pattern: /^(\d+) Chaos runes$/,
    'pt-BR': '$1 Chaos runes',
    es: '$1 Chaos runes',
  },
  {
    pattern: /^(\d+) Bolt racks$/,
    'pt-BR': '$1 Bolt racks',
    es: '$1 Bolt racks',
  },
  // T57: Barrows global broadcast
  {
    pattern: /^(.+) raided the Barrows Crypt \((\d+)\/6 brothers\) and pulled (.+)!$/,
    'pt-BR': '$1 saqueou a Barrows Crypt ($2/6 irmãos) e obteve $3!',
    es: '¡$1 saqueó la Barrows Crypt ($2/6 hermanos) y obtuvo $3!',
  },
  // T58: Barrows chest plunder
  {
    pattern: /^You plunder the Barrows Reward Chest \((\d+)\/6 brothers slain\): (.+)!$/,
    'pt-BR': 'Você saqueia o Barrows Reward Chest ($1/6 irmãos derrotados): $2!',
    es: '¡Saqueas el Barrows Reward Chest ($1/6 hermanos derrotados): $2!',
  },
  // T59: Cauldron of Thunder dip multiple meats
  {
    pattern: /^You dip (\d+) raw meats? into the crackling Cauldron of Thunder — they glow bright blue!$/,
    'pt-BR': 'Você mergulha $1 carne(s) crua(s) no crepitante Cauldron of Thunder — elas brilham em azul vivo!',
    es: '¡Sumerges $1 carne(s) cruda(s) en el chisporroteante Cauldron of Thunder — brillan en azul intenso!',
  },
  // T60: Cauldron of Thunder dip single meat
  {
    pattern: /^You dip the meat into the Cauldron of Thunder and pull out (.+)!$/,
    'pt-BR': 'Você mergulha a carne no Cauldron of Thunder e retira $1!',
    es: '¡Sumerges la carne en el Cauldron of Thunder y sacas $1!',
  },
  // T61: Brew fresh Herblore potion
  {
    pattern: /^You brew a fresh (.+)! \(\+(\d+) XP\)$/,
    'pt-BR': 'Você prepara uma $1 fresquinha! (+$2 XP)',
    es: '¡Preparas una $1 recién hecha! (+$2 XP)',
  },
  // T62: Kamfreena Defender trial started
  {
    pattern: /^Excellent! The Cyclopes right here will now drop your next Defender: (.+)\.$/,
    'pt-BR': 'Excelente! Os Cyclopes bem aqui agora derrubarão seu próximo Defender: $1.',
    es: '¡Excelente! Los Cyclopes justo aquí ahora soltarán tu próximo Defender: $1.',
  },
  // T63: Kamfreena reminder
  {
    pattern: /^Defeat the Cyclopes right here in the arena! Your next Defender drop is the (.+)\.$/,
    'pt-BR': 'Derrote os Cyclopes bem aqui na arena! Seu próximo Defender a cair é o $1.',
    es: '¡Derrota a los Cyclopes justo aquí en la arena! Tu próximo Defender en caer es el $1.',
  },
  // T64: Kamfreena keep climbing
  {
    pattern: /^Keep fighting the Cyclopes to climb all the way to Dragon Defender! \(Your next drop: (.+)\)$/,
    'pt-BR': 'Continue enfrentando os Cyclopes até alcançar o Dragon Defender! (Seu próximo drop: $1)',
    es: '¡Sigue luchando contra los Cyclopes hasta llegar al Dragon Defender! (Tu próximo botín: $1)',
  },
  // T65: Kamfreena Guild Champion welcome
  {
    pattern: /^Welcome back, Guild Champion! Your current Cyclops target drop is: (.+)\.$/,
    'pt-BR': 'Bem-vindo de volta, Guild Champion! Seu alvo atual de drop dos Cyclopes é: $1.',
    es: '¡Bienvenido de nuevo, Guild Champion! Tu objetivo actual de botín de los Cyclopes es: $1.',
  },
  // T66: BGS Warstrike on NPC
  {
    pattern: /^Your Warstrike shatters (.+)'s Defence \((\d+) → (\d+)\)!$/,
    'pt-BR': 'Seu Warstrike estilhaça a Defence de $1 ($2 → $3)!',
    es: '¡Tu Warstrike hace añicos la Defence de $1 ($2 → $3)!',
  },
  // T67: BGS Warstrike on Player
  {
    pattern: /^Your Warstrike drains (.+)'s Defence!$/,
    'pt-BR': 'Seu Warstrike drena a Defence de $1!',
    es: '¡Tu Warstrike drena la Defence de $1!',
  },
  // T68: SGS Healing Blade
  {
    pattern: /^Saradomin's Healing Blade restores \+(\d+) Hitpoints and \+(\d+) Prayer!$/,
    'pt-BR': 'A Healing Blade de Saradomin restaura +$1 Hitpoints e +$2 Prayer!',
    es: '¡La Healing Blade de Saradomin restaura +$1 Hitpoints y +$2 Prayer!',
  },
  // T69: ZGS Ice Cleave on NPC
  {
    pattern: /^Your Ice Cleave freezes (.+) in solid ice!$/,
    'pt-BR': 'Seu Ice Cleave congela $1 em gelo sólido!',
    es: '¡Tu Ice Cleave congela a $1 en hielo sólido!',
  },
  // T70: ZGS Ice Cleave on Player
  {
    pattern: /^Your Ice Cleave freezes (.+) solid!$/,
    'pt-BR': 'Seu Ice Cleave congela $1 completamente!',
    es: '¡Tu Ice Cleave congela por completo a $1!',
  },
  // T71: TzTok-Jad attack blocked by prayer
  {
    pattern: /^Your (Protect from Missiles|Protect from Magic) completely blocks TzTok-Jad's attack!$/,
    'pt-BR': 'Seu $1 bloqueia completamente o ataque de TzTok-Jad!',
    es: '¡Tu $1 bloquea por completo el ataque de TzTok-Jad!',
  },
  // T72: TzTok-Jad devastating hit
  {
    pattern: /^TzTok-Jad's devastating ([A-Z]+) attack slams into you for (\d+) damage! Watch his telegraphs & pray!$/,
    'pt-BR': 'O devastador ataque $1 de TzTok-Jad atinge você causando $2 de dano! Observe os sinais dele e ative sua oração!',
    es: '¡El devastador ataque $1 de TzTok-Jad te golpea causando $2 de daño! ¡Observa sus señales y usa tus plegarias!',
  },
  // T73: Vannaka current Slayer assignment
  {
    pattern: /^Your current Slayer assignment is (\d+) (.+?) \((.+)\)\.$/,
    'pt-BR': (_m, rem, mob, hint) =>
      `Sua tarefa atual de Slayer é abater ${rem} ${mob} (${tExactOrKeep('pt-BR', hint)}).`,
    es: (_m, rem, mob, hint) =>
      `Tu tarea actual de Slayer es derrotar ${rem} ${mob} (${tExactOrKeep('es', hint)}).`,
  },
  // T74: Vannaka assigns new Slayer task
  {
    pattern: /^Vannaka assigns you to slay (\d+) (.+?)! Location: (.+)\.$/,
    'pt-BR': (_m, qty, mob, hint) =>
      `Vannaka encarrega você de abater ${qty} ${mob}! Localização: ${tExactOrKeep('pt-BR', hint)}.`,
    es: (_m, qty, mob, hint) =>
      `¡Vannaka te encarga derrotar ${qty} ${mob}! Ubicación: ${tExactOrKeep('es', hint)}.`,
  },
  // T75: Slayer Task progress summary
  {
    pattern: /^Slayer Task: (\d+) (.+?) remaining \| Slayer Points: (\d+) \| Tasks Done: (\d+)\.$/,
    'pt-BR': 'Tarefa de Slayer: $1 $2 restantes | Slayer Points: $3 | Tarefas Concluídas: $4.',
    es: 'Tarea de Slayer: $1 $2 restantes | Slayer Points: $3 | Tareas Completadas: $4.',
  },
  // T76: No active Slayer task
  {
    pattern: /^You have no active Slayer task! Speak with Vannaka in the Slayer Tower or Edgeville Dungeon\. \(Slayer Points: (\d+)\)$/,
    'pt-BR': 'Você não tem nenhuma tarefa de Slayer ativa! Fale com Vannaka na Slayer Tower ou em Edgeville Dungeon. (Slayer Points: $1)',
    es: '¡No tienes ninguna tarea de Slayer activa! Habla con Vannaka en la Slayer Tower o en Edgeville Dungeon. (Slayer Points: $1)',
  },
  // T77: Global broadcast TzTok-Jad conquered
  {
    pattern: /^(.+) conquered TzTok-Jad \(Level 702\) in the TzHaar Fight Cave and claimed a Fire Cape!$/,
    'pt-BR': '$1 venceu TzTok-Jad (Nível 702) na TzHaar Fight Cave e conquistou uma Fire Cape!',
    es: '¡$1 venció a TzTok-Jad (Nivel 702) en la TzHaar Fight Cave y obtuvo una Fire Cape!',
  },
  // T78: Global broadcast General Graardor vanquished
  {
    pattern: /^(.+) vanquished General Graardor \(Level 624\) inside the God Wars Dungeon!$/,
    'pt-BR': '$1 derrotou General Graardor (Nível 624) dentro da God Wars Dungeon!',
    es: '¡$1 derrotó a General Graardor (Nivel 624) dentro de la God Wars Dungeon!',
  },
  // T79: Slayer task completed
  {
    pattern: /^You have completed your Slayer assignment! \(\+2,500 bonus Slayer XP, \+(\d+) Slayer Points -> Total: (\d+) pts\)\. Return to Vannaka for a new task!$/,
    'pt-BR': 'Você concluiu sua tarefa de Slayer! (+2.500 XP bônus de Slayer, +$1 Slayer Points -> Total: $2 pts). Volte a Vannaka para uma nova tarefa!',
    es: '¡Has completado tu tarea de Slayer! (+2.500 XP extra de Slayer, +$1 Slayer Points -> Total: $2 pts). ¡Regresa con Vannaka por una nueva tarea!',
  },
  // T80: Slayer task kill progress
  {
    pattern: /^Slayer task progress: (\d+) (.+?) left to slay\.$/,
    'pt-BR': 'Progresso da tarefa de Slayer: faltam $1 $2 para abater.',
    es: 'Progreso de tarea de Slayer: faltan $1 $2 por derrotar.',
  },
  // T81: God Wars Altar recharge
  {
    pattern: /^The God Wars Altar needs (\d+) more seconds to recharge before restoring you again\.$/,
    'pt-BR': 'O God Wars Altar precisa de mais $1 segundos para recarregar antes de restaurar você novamente.',
    es: 'El God Wars Altar necesita $1 segundos más para recargarse antes de volver a restaurarte.',
  },
  // T82: Forge Godsword
  {
    pattern: /^You lock the hilt onto the Godsword blade — forging the legendary (.+)! \(\+1,500 Smithing XP\)$/,
    'pt-BR': 'Você encaixa o punho na lâmina da Godsword — forjando a lendária $1! (+1.500 XP de Smithing)',
    es: '¡Encajas la empuñadura en la hoja de la Godsword — forjando la legendaria $1! (+1.500 XP de Smithing)',
  },
  // T83: Fletching level requirement
  {
    pattern: /^You need Level (\d+) Fletching to string that bow\.$/,
    'pt-BR': 'Você precisa de nível $1 de Fletching para encordoar esse arco.',
    es: 'Necesitas nivel $1 de Fletching para encordar ese arco.',
  },
  // T84: String bow
  {
    pattern: /^You string the (.+)! \(\+(\d+) Fletching XP\)$/,
    'pt-BR': 'Você encordoa o $1! (+$2 XP de Fletching)',
    es: '¡Encuerdas el $1! (+$2 XP de Fletching)',
  },
  // T85: Need Vial of water to brew
  {
    pattern: /^You need a Vial of water in your inventory to brew (.+)!$/,
    'pt-BR': 'Você precisa de um Vial of water no inventário para preparar $1!',
    es: '¡Necesitas un Vial of water en tu inventario para preparar $1!',
  },
  // T86: Brew potent potion
  {
    pattern: /^You brew a potent (.+)! \(\+(\d+) Herblore XP\)$/,
    'pt-BR': 'Você prepara uma potente $1! (+$2 XP de Herblore)',
    es: '¡Preparas una potente $1! (+$2 XP de Herblore)',
  },
  // T87: Vannaka dialogue statusLine (active task)
  {
    pattern: /^Current assignment: (\d+) (.+?) \((.+)\)\. Slayer Points: (\d+)\.$/,
    'pt-BR': (_m, rem, mob, hint, pts) =>
      `Tarefa atual: ${rem} ${mob} (${tExactOrKeep('pt-BR', hint)}). Slayer Points: ${pts}.`,
    es: (_m, rem, mob, hint, pts) =>
      `Tarea actual: ${rem} ${mob} (${tExactOrKeep('es', hint)}). Slayer Points: ${pts}.`,
  },
  // T88: Vannaka dialogue statusLine (no task)
  {
    pattern: /^You have no active Slayer task yet! Slayer Points: (\d+)\.$/,
    'pt-BR': 'Você ainda não tem uma tarefa de Slayer ativa! Slayer Points: $1.',
    es: '¡Todavía no tienes ninguna tarea de Slayer activa! Slayer Points: $1.',
  },
];
