// Authentic 12 Classic F2P Quests (28 Quest Points), Beginner Clue Scrolls & 9-Stage Tutorial Island (0..25)
// Updated to full 1024x1024x3 True-Scale Authentic F2P Gielinor Continent coordinates!

import { ClueScrollStep, HintArrowState, HudTabId, Plane, TutorialStep } from './types.js';
import { SkillId } from './skills.js';

export type QuestId =
  | 'cooks_assistant'
  | 'sheep_shearer'
  | 'goblin_diplomacy'
  | 'restless_ghost'
  | 'rune_mysteries'
  | 'vampyre_slayer'
  | 'romeo_and_juliet'
  | 'demon_slayer'
  | 'dragon_slayer'
  | 'imp_catcher'
  | 'dorics_quest'
  | 'ernest_the_chicken'
  | 'shield_of_arrav'
  | 'prince_ali_rescue'
  | 'black_knights_fortress'
  | 'the_knights_sword'
  | 'pirates_treasure'
  | 'witchs_potion'
  | 'misthalin_mystery'
  | 'the_corsair_curse'
  | 'x_marks_the_spot'
  | 'below_ice_mountain'
  | 'druidic_ritual'
  | 'lost_city'
  | 'warriors_guild_defenders';

export interface QuestReward {
  questPoints: number;
  xp?: Partial<Record<SkillId, number>>;
  items?: { itemId: string; qty: number }[];
  unlockText?: string;
}

export interface QuestDef {
  id: QuestId;
  name: string;
  difficulty: 'Novice' | 'Intermediate';
  startNpcId: string;
  startLocation: string;
  completeStage: number;
  rewards: QuestReward;
  stageJournal: Record<number, string[]>;
}

export const QUESTS: readonly QuestDef[] = [
  {
    id: 'cooks_assistant',
    name: "Cook's Assistant",
    difficulty: 'Novice',
    startNpcId: 'lumbridge_cook',
    startLocation: 'Lumbridge Castle Kitchen (Ground Floor)',
    completeStage: 2,
    rewards: {
      questPoints: 1,
      xp: { cooking: 300 },
      unlockText: 'Permission to use the Cook-o-matic Range (-5% burn rate).',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to the Cook in the Lumbridge Castle kitchen.'],
      1: [
        'The Cook needs ingredients for Duke Horacio\'s birthday cake:',
        '- 1 Egg (found at the Chicken Coop east of River Lum)',
        '- 1 Bucket of Milk (milk a Dairy Cow east of Lumbridge)',
        '- 1 Pot of Flour (pick Wheat north-west, mill it at Mill Lane Mill)',
      ],
      2: [
        'I brought the Egg, Bucket of Milk, and Pot of Flour to the Cook.',
        'Quest Complete! I earned 1 Quest Point and 300 Cooking XP.',
      ],
    },
  },
  {
    id: 'sheep_shearer',
    name: 'Sheep Shearer',
    difficulty: 'Novice',
    startNpcId: 'fred_the_farmer',
    startLocation: 'Fred the Farmer\'s House (NW of Lumbridge)',
    completeStage: 2,
    rewards: {
      questPoints: 1,
      xp: { crafting: 150 },
      items: [{ itemId: 'coins', qty: 60 }],
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Fred the Farmer north-west of Lumbridge Castle.'],
      1: [
        'Fred asked me to collect 20 Balls of Wool.',
        'Pick up Shears in Fred\'s house, shear Sheep in the pen, and spin Wool on the 1st-floor Spinning Wheel in Lumbridge Castle.',
      ],
      2: [
        'I delivered 20 Balls of Wool to Fred the Farmer.',
        'Quest Complete! I earned 1 Quest Point, 150 Crafting XP, and 60 Coins.',
      ],
    },
  },
  {
    id: 'goblin_diplomacy',
    name: 'Goblin Diplomacy',
    difficulty: 'Novice',
    startNpcId: 'general_wartface',
    startLocation: 'Goblin Village (North of Falador / NW of Barbarian Village)',
    completeStage: 4,
    rewards: {
      questPoints: 5,
      xp: { crafting: 200 },
      items: [{ itemId: 'gold_bar', qty: 1 }],
    },
    stageJournal: {
      0: [
        'I can start this quest by speaking to General Wartface or General Bentnoze in Goblin Village north of Falador.',
      ],
      1: [
        'The goblin generals are arguing over armour colours! Obtain 3 Goblin Mails.',
        'Visit Aggie the Witch in Draynor Village to get Orange Dye and Blue Dye.',
        'Bring them Orange Goblin Mail first.',
      ],
      2: ['The generals disliked Orange armour. Bring them Blue Goblin Mail next.'],
      3: ['The generals disliked Blue armour too! Bring them plain Brown Goblin Mail.'],
      4: [
        'The goblins finally agreed on their original Brown armour!',
        'Quest Complete! I earned 5 Quest Points, 200 Crafting XP, and a Gold Bar.',
      ],
    },
  },
  {
    id: 'restless_ghost',
    name: 'The Restless Ghost',
    difficulty: 'Novice',
    startNpcId: 'father_aereck',
    startLocation: 'Lumbridge Church',
    completeStage: 5,
    rewards: {
      questPoints: 1,
      xp: { prayer: 1125 },
      unlockText: 'Keep the Amulet of Ghostspeak.',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Father Aereck in Lumbridge Church.'],
      1: ['Father Aereck sent me to find Father Urhney in the Lumbridge Swamp shed to learn how to speak with ghosts.'],
      2: ['Father Urhney gave me the Amulet of Ghostspeak. Equip it and open the coffin in Lumbridge Graveyard.'],
      3: [
        'The Restless Ghost told me his skull was stolen and hidden in the Wizard\'s Tower Basement.',
        'Travel south of Draynor to the Wizard\'s Tower, climb down the ladder, and search the altar.',
      ],
      4: ['I recovered the Muddy Skull! Use it on the coffin in Lumbridge Graveyard to put the ghost to rest.'],
      5: [
        'The ghost returned peacefully to his grave.',
        'Quest Complete! I earned 1 Quest Point and 1,125 Prayer XP.',
      ],
    },
  },
  {
    id: 'rune_mysteries',
    name: 'Rune Mysteries',
    difficulty: 'Novice',
    startNpcId: 'duke_horacio',
    startLocation: 'Lumbridge Castle (1st Floor)',
    completeStage: 4,
    rewards: {
      questPoints: 1,
      items: [{ itemId: 'air_talisman', qty: 1 }],
      unlockText: 'Unlocks Runecrafting and access to the Air Altar!',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Duke Horacio on the 1st floor of Lumbridge Castle.'],
      1: ['Duke Horacio gave me an Air Talisman to deliver to Archmage Sedridor in the Wizard\'s Tower Basement.'],
      2: ['Archmage Sedridor entrusted me with a Research Package for Aubury at Varrock\'s Rune Shop.'],
      3: ['Aubury studied the package and gave me Research Notes to return to Archmage Sedridor.'],
      4: [
        'I uncovered the lost art of Runecrafting for the Wizards\' Tower!',
        'Quest Complete! I earned 1 Quest Point and unlocked the Air Altar.',
      ],
    },
  },
  {
    id: 'vampyre_slayer',
    name: 'Vampyre Slayer',
    difficulty: 'Intermediate',
    startNpcId: 'morgan',
    startLocation: 'Draynor Village',
    completeStage: 3,
    rewards: {
      questPoints: 3,
      xp: { attack: 4825 },
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Morgan in Draynor Village.'],
      1: [
        'Morgan asked me to seek Dr. Harlow at the Blue Moon Inn in Varrock for advice on slaying Count Draynor.',
        'Tip: Search the cupboard upstairs in Morgan\'s house for Garlic to weaken the vampyre!',
      ],
      2: [
        'Dr. Harlow gave me a Stake after I bought him a Beer. Bring the Stake and a Hammer (plus Garlic!) to Draynor Manor Crypt and defeat Count Draynor.',
      ],
      3: [
        'I drove the stake through Count Draynor and freed Draynor Village from terror!',
        'Quest Complete! I earned 3 Quest Points and 4,825 Attack XP.',
      ],
    },
  },
  {
    id: 'romeo_and_juliet',
    name: 'Romeo & Juliet',
    difficulty: 'Novice',
    startNpcId: 'romeo',
    startLocation: 'Varrock Central Square',
    completeStage: 4,
    rewards: {
      questPoints: 5,
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Romeo near the fountain in Varrock Square.'],
      1: ['Romeo asked me to deliver his love to Juliet on the balcony west of Varrock Square.'],
      2: ['Juliet gave me a Message for Romeo. Deliver it to Romeo, then consult Father Lawrence at Varrock Church.'],
      3: ['Bring Cadava Berries to the Varrock Apothecary to brew a Cadava Potion for Juliet, then tell Romeo!'],
      4: ['Romeo and Juliet\'s tale reached its unforgettable conclusion. Quest Complete! I earned 5 Quest Points.'],
    },
  },
  {
    id: 'demon_slayer',
    name: 'Demon Slayer',
    difficulty: 'Novice',
    startNpcId: 'sir_prysin',
    startLocation: 'Varrock Palace / Central Square',
    completeStage: 4,
    rewards: {
      questPoints: 3,
      items: [{ itemId: 'silverlight', qty: 1 }],
      unlockText: 'Keep the demon-slaying sword Silverlight!',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Sir Prysin inside Varrock Palace.'],
      1: ['Sir Prysin needs 3 keys to unlock Silverlight: one from Varrock Palace drain, one from Captain Rovin, and one from Wizard Traiborn.'],
      2: ['I recovered all three keys and claimed Silverlight from Sir Prysin!'],
      3: ['Wield Silverlight at the Dark Wizards\' Stone Circle south of Varrock and banish the demon Delrith!'],
      4: ['I banished Delrith with Silverlight and saved Varrock! Quest Complete! I earned 3 Quest Points.'],
    },
  },
  {
    id: 'dragon_slayer',
    name: 'Dragon Slayer',
    difficulty: 'Intermediate',
    startNpcId: 'guildmaster',
    startLocation: "Champions' Guild (South of Varrock)",
    completeStage: 5,
    rewards: {
      questPoints: 2,
      xp: { strength: 18650, defence: 18650 },
      unlockText: 'Unlocks wearing the Rune Platebody and Green Dragonhide Body!',
    },
    stageJournal: {
      0: ['I can start this epic F2P quest by speaking to the Guildmaster inside the Champions\' Guild.'],
      1: ['Speak to Oziach west of Edgeville to learn how to prove myself worthy of wearing a Rune Platebody.'],
      2: ['Recover the 3 Crandor Map fragments (Melzar\'s Maze, Ice Mountain Oracle, and Wormbrain in Port Sarim Jail) and an Anti-dragon shield from Duke Horacio!'],
      3: ['Repair the Lady Lumbridge at Port Sarim Docks with Planks & Steel Nails and hire Ned to sail to Crandor Island.'],
      4: ['Slay the fearsome green dragon Elvarg on Crandor Island and return her head to Oziach!'],
      5: ['I defeated Elvarg the Dragon! Quest Complete! I earned 2 Quest Points, 18,650 Strength & Defence XP, and can now wear the Rune Platebody!'],
    },
  },
  {
    id: 'imp_catcher',
    name: 'Imp Catcher',
    difficulty: 'Novice',
    startNpcId: 'wizard_mizgog',
    startLocation: "Wizards' Tower (2nd Floor)",
    completeStage: 2,
    rewards: {
      questPoints: 1,
      xp: { magic: 875 },
      items: [{ itemId: 'amulet_of_accuracy', qty: 1 }],
    },
    stageJournal: {
      0: ["I can start this quest by speaking to Wizard Mizgog on the top floor of the Wizards' Tower."],
      1: ['Hunt mischievous Imps across Misthalin, Asgarnia and Karamja to recover 4 magical beads: Red, Yellow, Black, and White.'],
      2: ['I returned all 4 magical beads to Wizard Mizgog! Quest Complete! I earned 1 Quest Point, 875 Magic XP, and an Amulet of Accuracy.'],
    },
  },
  {
    id: 'dorics_quest',
    name: "Doric's Quest",
    difficulty: 'Novice',
    startNpcId: 'doric',
    startLocation: "Doric's Hut (North of Falador)",
    completeStage: 2,
    rewards: {
      questPoints: 1,
      xp: { mining: 1300 },
      items: [{ itemId: 'coins', qty: 180 }],
      unlockText: "Permission to use Doric's whetstone anvils north of Falador.",
    },
    stageJournal: {
      0: ["I can start this quest by speaking to Doric the dwarf north of Falador near Ice Mountain."],
      1: ['Doric needs 6 Clay, 4 Copper Ore, and 2 Iron Ore mined from the nearby Dwarven Mine or Rimmington Mine.'],
      2: ['I delivered the ores to Doric! Quest Complete! I earned 1 Quest Point, 1,300 Mining XP, and 180 Coins.'],
    },
  },
  {
    id: 'ernest_the_chicken',
    name: 'Ernest the Chicken',
    difficulty: 'Novice',
    startNpcId: 'veronica',
    startLocation: 'Draynor Manor Front Gate',
    completeStage: 3,
    rewards: {
      questPoints: 4,
      items: [{ itemId: 'coins', qty: 300 }],
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Veronica outside the spooky gates of Draynor Manor.'],
      1: ['Professor Oddenstein on the top floor of Draynor Manor accidentally turned Ernest into a chicken!'],
      2: ['Search Draynor Manor to recover the Oil Can, Rubber Tube, and Pressure Gauge for Professor Oddenstein\'s machine.'],
      3: ['Professor Oddenstein restored Ernest back to human form! Quest Complete! I earned 4 Quest Points and 300 Coins.'],
    },
  },
  {
    id: 'shield_of_arrav',
    name: 'Shield of Arrav',
    difficulty: 'Novice',
    startNpcId: 'reldo',
    startLocation: 'Varrock Palace Library',
    completeStage: 4,
    rewards: {
      questPoints: 1,
      items: [{ itemId: 'coins', qty: 600 }],
      unlockText: 'Honored by King Roald of Varrock!',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Reldo in the Varrock Palace Library.'],
      1: ['Read the Shield of Arrav book and choose between the Phoenix Gang (South Varrock) or Black Arm Gang (SW Varrock).'],
      2: ['Recover both halves of the broken Shield of Arrav and have Curator Haig Halen certify them at Varrock Museum.'],
      3: ['Deliver the Shield Certificate to King Roald in Varrock Palace!'],
      4: ['King Roald rewarded me for returning the Shield of Arrav! Quest Complete! I earned 1 Quest Point and 600 Coins.'],
    },
  },
  {
    id: 'prince_ali_rescue',
    name: 'Prince Ali Rescue',
    difficulty: 'Novice',
    startNpcId: 'hassan',
    startLocation: 'Al Kharid Palace',
    completeStage: 5,
    rewards: {
      questPoints: 3,
      items: [{ itemId: 'coins', qty: 700 }],
      unlockText: 'Free passage through the Al Kharid Toll Gate forever!',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Chancellor Hassan inside Al Kharid Palace.'],
      1: ['Speak to Osman outside the palace to learn how to disguise Prince Ali and copy Lady Keli\'s jail key.'],
      2: ['Gather a Blonde Wig (Ned + Aggie), Skin Paste, Pink Skirt, Rope, Soft Clay key imprint, and 3 Beers for Guard Joe.'],
      3: ['Get Guard Joe drunk, tie up Lady Keli, unlock Draynor Jail, and disguise Prince Ali!'],
      4: ['Return to Chancellor Hassan in Al Kharid Palace for my reward!'],
      5: ['Prince Ali returned safely! Quest Complete! I earned 3 Quest Points, 700 Coins, and free Al Kharid Gate passage.'],
    },
  },
  {
    id: 'black_knights_fortress',
    name: "Black Knights' Fortress",
    difficulty: 'Intermediate',
    startNpcId: 'sir_amik_varze',
    startLocation: "White Knights' Castle (2nd Floor, Falador)",
    completeStage: 4,
    rewards: {
      questPoints: 3,
      items: [{ itemId: 'coins', qty: 2500 }],
    },
    stageJournal: {
      0: ["I can start this quest (requires 12 Quest Points) by speaking to Sir Amik Varze in White Knights' Castle."],
      1: ["Wear a Bronze Med Helm and Iron Chainbody to infiltrate the Black Knights' Fortress north of Ice Mountain."],
      2: ['Eavesdrop through the secret grill and sabotage the Witch\'s invincibility potion by dropping a normal Cabbage into the cauldron!'],
      3: ["Report the sabotage back to Sir Amik Varze in White Knights' Castle!"],
      4: ["I foiled the Black Knights' plot! Quest Complete! I earned 3 Quest Points and 2,500 Coins."],
    },
  },
  {
    id: 'the_knights_sword',
    name: "The Knight's Sword",
    difficulty: 'Intermediate',
    startNpcId: 'squire',
    startLocation: "White Knights' Castle Courtyard (Falador)",
    completeStage: 5,
    rewards: {
      questPoints: 1,
      xp: { smithing: 12725 },
      unlockText: 'Ability to smelt and smith Blurite Ore.',
    },
    stageJournal: {
      0: ["I can start this quest by speaking to the Squire in the White Knights' Castle courtyard."],
      1: ['Consult Reldo in Varrock Palace Library about the Imcando Dwarves, then visit Thurgo on Mudskipper Point with a Redberry Pie.'],
      2: ["Recover the sword portrait from Sir Vyvin's cupboard on the 2nd floor of White Knights' Castle."],
      3: ['Mine Blurite Ore in the Asgarnian Ice Dungeon (requires 10 Mining) and bring it with 2 Iron Bars to Thurgo.'],
      4: ['Deliver the freshly forged Blurite Sword back to the Squire!'],
      5: ["I forged a replacement Blurite Sword! Quest Complete! I earned 1 Quest Point and 12,725 Smithing XP."],
    },
  },
  {
    id: 'pirates_treasure',
    name: "Pirate's Treasure",
    difficulty: 'Novice',
    startNpcId: 'redbeard_frank',
    startLocation: 'Port Sarim Docks',
    completeStage: 4,
    rewards: {
      questPoints: 2,
      items: [
        { itemId: 'coins', qty: 450 },
        { itemId: 'gold_ring', qty: 1 },
        { itemId: 'emerald', qty: 1 },
      ],
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Redbeard Frank near the Rusty Anchor in Port Sarim.'],
      1: ['Smuggle Karamjan Rum off Musa Point inside Luthas\'s banana crate and collect it from Wydin\'s backroom in Port Sarim!'],
      2: ['Give the Rum to Redbeard Frank for the Chest Key, open the chest upstairs in the Blue Moon Inn, and read the Pirate Message.'],
      3: ['Bring a Spade to Falador Park, dig in the south garden, defeat the Gardener, and claim One-Eyed Hector\'s treasure!'],
      4: ['I unearthed Hector\'s pirate treasure! Quest Complete! I earned 2 Quest Points, 450 Coins, an Emerald, and a Gold Ring.'],
    },
  },
  {
    id: 'witchs_potion',
    name: "Witch's Potion",
    difficulty: 'Novice',
    startNpcId: 'hetty',
    startLocation: 'Rimmington',
    completeStage: 3,
    rewards: {
      questPoints: 1,
      xp: { magic: 325 },
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Hetty in her cottage in Rimmington.'],
      1: ['Hetty needs 4 dark ingredients: Burnt Meat, Eye of Newt (Betty in Port Sarim), an Onion, and a Rat\'s Tail.'],
      2: ['I delivered the ingredients to Hetty. Drink from her bubbling cauldron to complete the ritual!'],
      3: ['I drank Hetty\'s brew and felt magic surge through me! Quest Complete! I earned 1 Quest Point and 325 Magic XP.'],
    },
  },
  {
    id: 'misthalin_mystery',
    name: 'Misthalin Mystery',
    difficulty: 'Novice',
    startNpcId: 'abigale',
    startLocation: 'Lumbridge Swamp (South-East Coast)',
    completeStage: 4,
    rewards: {
      questPoints: 1,
      xp: { crafting: 600 },
      items: [
        { itemId: 'uncut_ruby', qty: 1 },
        { itemId: 'uncut_emerald', qty: 1 },
        { itemId: 'uncut_sapphire', qty: 1 },
      ],
    },
    stageJournal: {
      0: ['I can start this quest by investigating the mysterious note and speaking to Abigale in Lumbridge Swamp.'],
      1: ['Explore the manor clues, solve the piano and barrel puzzles, and uncover the identity of the masked killer!'],
      2: ['Confront the killer and reflect their mirror magic back at them!'],
      3: ['Speak with Abigale to conclude the investigation.'],
      4: ['I solved the Misthalin Mystery! Quest Complete! I earned 1 Quest Point, 600 Crafting XP, and uncut gems.'],
    },
  },
  {
    id: 'the_corsair_curse',
    name: 'The Corsair Curse',
    difficulty: 'Novice',
    startNpcId: 'captain_tock',
    startLocation: 'Port Sarim / Falador Farm',
    completeStage: 4,
    rewards: {
      questPoints: 2,
      unlockText: 'Unlocks the Corsair Cove Resource Dungeon (Ogress Warriors & Shamans)!',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Captain Tock south of Falador or at Port Sarim Docks.'],
      1: ['Sail to Corsair Cove and investigate why the pirate crew fell ill — question Arsen, Colin, Gnocci, and Ithoi!'],
      2: ['Uncover Ithoi the Navigator\'s poisoning plot and defeat Ithoi in his beachside hut!'],
      3: ['Report the truth to Captain Tock at Corsair Cove Docks.'],
      4: ['I lifted the Corsair Curse! Quest Complete! I earned 2 Quest Points and unlocked Corsair Cove Dungeon.'],
    },
  },
  {
    id: 'x_marks_the_spot',
    name: 'X Marks the Spot',
    difficulty: 'Novice',
    startNpcId: 'veos',
    startLocation: 'The Sheared Ram Pub (Lumbridge)',
    completeStage: 3,
    rewards: {
      questPoints: 1,
      items: [{ itemId: 'coins', qty: 200 }],
      unlockText: 'Antique XP Lamp (300 XP in any skill) and unlocks Kourend charter dialogue.',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Veos inside The Sheared Ram pub in Lumbridge.'],
      1: ['Follow Veos\'s treasure scroll clues with a Spade: Bob\'s Axes, Lumbridge Castle Kitchen, Draynor Jail, and the Draynor Pig Pen!'],
      2: ['Deliver the Ancient Casket to Veos at Port Sarim Docks!'],
      3: ['I delivered the Ancient Casket to Veos! Quest Complete! I earned 1 Quest Point and 200 Coins.'],
    },
  },
  {
    id: 'below_ice_mountain',
    name: 'Below Ice Mountain',
    difficulty: 'Novice',
    startNpcId: 'willow',
    startLocation: 'South of Ice Mountain',
    completeStage: 4,
    rewards: {
      questPoints: 1,
      items: [{ itemId: 'coins', qty: 2000 }],
      unlockText: 'Unlocks the Ruins of Camdozaal (Barronite Mining, Sacred Fishing, Chaos Golems) & the Flex emote!',
    },
    stageJournal: {
      0: ['I can start this quest (requires 16 Quest Points) by speaking to Willow south of Ice Mountain.'],
      1: ['Recruit Willow\'s heist crew: Checkal (Barbarian Village), Burntof (Falador Rising Sun), and Marley (Varrock Square).'],
      2: ['Unlock the ancient doors beneath Ice Mountain and defeat the Ancient Guardian inside Camdozaal!'],
      3: ['Speak with Willow inside the newly opened Ruins of Camdozaal.'],
      4: ['I opened the Ruins of Camdozaal! Quest Complete! I earned 1 Quest Point, 2,000 Coins, and the Flex emote.'],
    },
  },
  // === WAVE 4 ICONIC BONUS QUESTS (100% FREE FOR ALL PLAYERS!) ===
  {
    id: 'druidic_ritual',
    name: 'Druidic Ritual',
    difficulty: 'Novice',
    startNpcId: 'kaqemeex',
    startLocation: 'Taverley Stone Circle',
    completeStage: 3,
    rewards: {
      questPoints: 4,
      xp: { herblore: 250 },
      items: [{ itemId: 'prayer_potion_4', qty: 2 }],
      unlockText: 'Unlocks Taverley Herblore & Super Potion Brewing (100% Free Bonus)!',
    },
    stageJournal: {
      0: ['I can start this quest by speaking to Kaqemeex at the Druids\' Stone Circle north of Taverley.'],
      1: ['Kaqemeex sent me to Sanfew in Taverley, who asked for four enchanted raw meats: Beef, Rat Meat, Bear Meat, and Chicken dipped in the Cauldron of Thunder inside Taverley Dungeon!'],
      2: ['I delivered the enchanted meats to Sanfew! Return to Kaqemeex at the Stone Circle to complete the ritual.'],
      3: ['I completed the Druidic Ritual! Quest Complete! I earned 4 Quest Points, 250 Herblore XP, and unlocked Taverley Herblore & Super Potions!'],
    },
  },
  {
    id: 'lost_city',
    name: 'Lost City',
    difficulty: 'Intermediate',
    startNpcId: 'shamus',
    startLocation: 'Lumbridge Swamp (Zanaris Shed / Camp)',
    completeStage: 4,
    rewards: {
      questPoints: 3,
      items: [{ itemId: 'dramen_staff', qty: 1 }],
      unlockText: 'Unlocks Zanaris Fairy Glade, the Dragon Market (Dragon Longsword, Dagger & Battleaxe) & Lunar Mushrooms!',
    },
    stageJournal: {
      0: ['I can start this quest by tracking down the leprechaun Shamus near the Lumbridge Swamp shed!'],
      1: ['Shamus revealed that entering the Lost City of Zanaris requires a Dramen Staff carved from a Dramen Branch guarded by a fierce Tree Spirit.'],
      2: ['I cut a Dramen Branch and carved it into a Dramen Staff! Equip the Dramen Staff and enter the wooden shed in Lumbridge Swamp!'],
      3: ['I stepped through the magical Lumbridge Swamp shed into the moonlit Fairy City of Zanaris! Speak with the Fairy Shopkeeper to complete my journey.'],
      4: ['I discovered the Lost City of Zanaris! Quest Complete! I earned 3 Quest Points and unlocked the Zanaris Dragon Market!'],
    },
  },
  {
    id: 'warriors_guild_defenders',
    name: "Warriors' Guild Defenders",
    difficulty: 'Intermediate',
    startNpcId: 'kamfreena',
    startLocation: "Burthorpe Warriors' Guild (1st Floor)",
    completeStage: 3,
    rewards: {
      questPoints: 1,
      xp: { attack: 2500, strength: 2500 },
      unlockText: 'Unlocks sequential Bronze → Dragon Defender drops from the Warriors\' Guild Cyclopes!',
    },
    stageJournal: {
      0: ['I can start this trial by speaking to Kamfreena on the 1st floor of the Warriors\' Guild in Burthorpe.'],
      1: ['Kamfreena challenged me to prove my martial prowess by defeating Cyclopes upstairs and claiming a Bronze Defender (then climbing all the way up to Dragon Defender!).'],
      2: ['I claimed a Defender from the Cyclopes! Show it to Kamfreena to earn my guild commendation.'],
      3: ['I mastered the Warriors\' Guild Cyclops Arena! Quest Complete! I earned 1 Quest Point, 2,500 Attack & Strength XP, and unlocked the Bronze → Dragon Defender ladder!'],
    },
  },
] as const;

export const QUESTS_BY_ID: Record<QuestId, QuestDef> = Object.fromEntries(
  QUESTS.map((q) => [q.id, q])
) as Record<QuestId, QuestDef>;

export const MAX_QUEST_POINTS = QUESTS.reduce((s, q) => s + q.rewards.questPoints, 0); // Dynamic QP total across all 25 quests (52 QP!)

export function getTotalQuestPoints(stages: Partial<Record<QuestId, number>>): number {
  let qp = 0;
  for (const q of QUESTS) {
    if ((stages[q.id] ?? 0) >= q.completeStage) {
      qp += q.rewards.questPoints;
    }
  }
  return qp;
}

// === Canonical Named Tutorial Island Coordinates (1:1.02 Hand-Authored Island x:695..785, z:952..1012 + Cavern 840..888, 16..54!) ===
export const TUTORIAL_COORDS = {
  guide: { x: 717, z: 966, plane: 0 as Plane },
  guideDoor: { x: 720, z: 968, plane: 0 as Plane },
  survivalExpert: { x: 729, z: 980, plane: 0 as Plane },
  tree: { x: 724, z: 974, plane: 0 as Plane },
  campfire: { x: 731, z: 980, plane: 0 as Plane },
  fishingSpot: { x: 733, z: 984, plane: 0 as Plane },
  survivalGate: { x: 720, z: 984, plane: 0 as Plane },
  chef: { x: 712, z: 982, plane: 0 as Plane },
  chefRange: { x: 709, z: 980, plane: 0 as Plane },
  chefSouthDoor: { x: 707, z: 982, plane: 0 as Plane },
  questGuide: { x: 730, z: 966, plane: 0 as Plane },
  cavernLadderDown: { x: 733, z: 965, plane: 0 as Plane },
  miningInstructor: { x: 850, z: 26, plane: 0 as Plane },
  tinRock: { x: 845, z: 30, plane: 0 as Plane },
  copperRock: { x: 854, z: 30, plane: 0 as Plane },
  furnace: { x: 849, z: 36, plane: 0 as Plane },
  anvil: { x: 854, z: 36, plane: 0 as Plane },
  cavernGate: { x: 861, z: 32, plane: 0 as Plane },
  combatInstructor: { x: 868, z: 28, plane: 0 as Plane },
  ratGate: { x: 870, z: 36, plane: 0 as Plane },
  cavernLadderUp: { x: 878, z: 46, plane: 0 as Plane },
  bankBooth: { x: 747, z: 967, plane: 0 as Plane },
  accountGuide: { x: 756, z: 970, plane: 0 as Plane },
  brotherBrace: { x: 752, z: 984, plane: 0 as Plane },
  chapelExitDoor: { x: 746, z: 986, plane: 0 as Plane },
  magicInstructor: { x: 766, z: 997, plane: 0 as Plane },
  chickenPen: { x: 756, z: 998, plane: 0 as Plane },
} as const;

// === Beginner Treasure Trail Clue Scroll Dig Spots across 1:1.02 Hand-Authored Gielinor (8/8 exact centers walkable!) ===
export const BEGINNER_CLUE_STEPS: readonly ClueScrollStep[] = [
  { id: 'clue_lumbridge_mill', tier: 'beginner', hint: 'Dig beside the golden scarecrow in the Mill Lane wheat field north-west of Lumbridge.', targetX: 397, targetZ: 727, targetPlane: 0, radius: 8 },
  { id: 'clue_draynor_willows', tier: 'beginner', hint: 'Dig beneath the swaying willow trees south of Draynor Market.', targetX: 309, targetZ: 803, targetPlane: 0, radius: 10 },
  { id: 'clue_falador_park', tier: 'beginner', hint: 'Dig near the sparkling duck pond bridge in Falador Park.', targetX: 222, targetZ: 654, targetPlane: 0, radius: 8 },
  { id: 'clue_varrock_fountain', tier: 'beginner', hint: 'Dig beside the bronze hero fountain in the heart of Varrock Square.', targetX: 448, targetZ: 589, targetPlane: 0, radius: 8 },
  { id: 'clue_rimmington_mine', tier: 'beginner', hint: 'Dig amidst the copper and iron rocks of Rimmington Mine.', targetX: 184, targetZ: 801, targetPlane: 0, radius: 8 },
  { id: 'clue_al_kharid_oasis', tier: 'beginner', hint: 'Dig beneath the desert palms surrounding the Al Kharid Oasis.', targetX: 536, targetZ: 787, targetPlane: 0, radius: 10 },
  { id: 'clue_ice_mountain', tier: 'beginner', hint: 'Dig atop the snowy summit of Ice Mountain north of Falador.', targetX: 229, targetZ: 528, targetPlane: 0, radius: 8 },
  { id: 'clue_karamja_bananas', tier: 'beginner', hint: 'Dig amidst the lush banana plantation west of Musa Point pier on Karamja.', targetX: 128, targetZ: 880, targetPlane: 0, radius: 10 },
];

// === Complete 9-Stage Tutorial Island Metadata (tutorialStep 0..25) ===
export interface TutorialStepMeta {
  step: TutorialStep;
  stage: number;
  title: string;
  instruction: string;
  hintType: 'none' | 'npc' | 'object' | 'tile' | 'tab';
  npcTypeId?: string;
  x?: number;
  z?: number;
  plane?: Plane;
  tab?: HudTabId;
  highlightItems?: readonly string[];
  highlightSpell?: string;
  highlightPrayer?: string;
  focusNpcTypeId?: string;
  focusX?: number;
  focusZ?: number;
}

export const TUTORIAL_STEPS: readonly TutorialStepMeta[] = [
  { step: 0, stage: 1, title: 'Design Your Character', instruction: 'Customize your appearance and click Accept to begin your adventure on Tutorial Island.', hintType: 'none', focusNpcTypeId: 'gielinor_guide', focusX: TUTORIAL_COORDS.guide.x, focusZ: TUTORIAL_COORDS.guide.z },
  { step: 1, stage: 1, title: 'Getting Started', instruction: 'Talk to the Gielinor Guide standing in front of you.', hintType: 'npc', npcTypeId: 'gielinor_guide', ...TUTORIAL_COORDS.guide, focusNpcTypeId: 'gielinor_guide', focusX: TUTORIAL_COORDS.guide.x, focusZ: TUTORIAL_COORDS.guide.z },
  { step: 2, stage: 1, title: 'Options Menu', instruction: 'Click the flashing Settings wrench icon, then talk to the Gielinor Guide and exit through the east door.', hintType: 'tab', tab: 'settings', ...TUTORIAL_COORDS.guideDoor, focusNpcTypeId: 'gielinor_guide', focusX: TUTORIAL_COORDS.guide.x, focusZ: TUTORIAL_COORDS.guide.z },
  { step: 3, stage: 2, title: 'Survival Expert', instruction: 'Walk east and talk to the Survival Expert to receive your Bronze Axe and Tinderbox.', hintType: 'npc', npcTypeId: 'survival_expert', ...TUTORIAL_COORDS.survivalExpert },
  { step: 4, stage: 2, title: 'Woodcutting & Firemaking', instruction: 'Chop down a Tree to get Logs, then Use your Tinderbox on the Logs to light a fire.', hintType: 'object', ...TUTORIAL_COORDS.tree, highlightItems: ['bronze_axe', 'tinderbox', 'logs'] },
  { step: 5, stage: 2, title: 'Your Skills', instruction: 'Click the flashing Skills tab, then speak to the Survival Expert again for a Small Fishing Net.', hintType: 'tab', tab: 'skills', ...TUTORIAL_COORDS.survivalExpert },
  { step: 6, stage: 2, title: 'Fishing & Cooking', instruction: 'Click the Net Fishing Spot to catch Raw Shrimps, then Use them on your fire to cook them.', hintType: 'object', ...TUTORIAL_COORDS.fishingSpot, highlightItems: ['small_fishing_net', 'raw_shrimps'] },
  { step: 7, stage: 2, title: 'Moving On', instruction: "Open the wooden gate west of the glade and follow the path to the Master Chef's kitchen.", hintType: 'tile', ...TUTORIAL_COORDS.survivalGate, focusNpcTypeId: 'master_chef', focusX: TUTORIAL_COORDS.chef.x, focusZ: TUTORIAL_COORDS.chef.z },
  { step: 8, stage: 3, title: 'Master Chef', instruction: 'Talk to the Master Chef inside the kitchen to learn how to bake bread.', hintType: 'npc', npcTypeId: 'master_chef', ...TUTORIAL_COORDS.chef, focusNpcTypeId: 'master_chef', focusX: TUTORIAL_COORDS.chef.x, focusZ: TUTORIAL_COORDS.chef.z },
  { step: 9, stage: 3, title: 'Making Dough & Baking', instruction: 'Use the Pot of Flour on the Bucket of Water to make Bread Dough, then bake it on the Cooking Range.', hintType: 'object', ...TUTORIAL_COORDS.chefRange, highlightItems: ['pot_of_flour', 'bucket_of_water', 'bread_dough'], focusNpcTypeId: 'master_chef', focusX: TUTORIAL_COORDS.chef.x, focusZ: TUTORIAL_COORDS.chef.z },
  { step: 10, stage: 3, title: 'Running & Emotes', instruction: "Toggle Run ON (or click the Emotes tab), then exit the west kitchen door and head to the Quest Guide's house.", hintType: 'tab', tab: 'emotes', ...TUTORIAL_COORDS.chefSouthDoor, focusNpcTypeId: 'master_chef', focusX: TUTORIAL_COORDS.chef.x, focusZ: TUTORIAL_COORDS.chef.z },
  { step: 11, stage: 4, title: 'Quest Guide', instruction: 'Talk to the Quest Guide, open the flashing Quests tab, then talk to him again.', hintType: 'npc', npcTypeId: 'quest_guide', ...TUTORIAL_COORDS.questGuide, focusNpcTypeId: 'quest_guide', focusX: TUTORIAL_COORDS.questGuide.x, focusZ: TUTORIAL_COORDS.questGuide.z },
  { step: 12, stage: 4, title: 'Into the Cavern', instruction: "Climb down the ladder inside the Quest Guide's house to reach the mining cavern.", hintType: 'object', ...TUTORIAL_COORDS.cavernLadderDown, focusNpcTypeId: 'quest_guide', focusX: TUTORIAL_COORDS.questGuide.x, focusZ: TUTORIAL_COORDS.questGuide.z },
  { step: 13, stage: 5, title: 'Prospecting Rocks', instruction: 'Talk to the Mining Instructor, then right-click Prospect on both a Tin rock and a Copper rock.', hintType: 'npc', npcTypeId: 'mining_instructor', ...TUTORIAL_COORDS.miningInstructor },
  { step: 14, stage: 5, title: 'Mining Ore', instruction: 'Talk to the Mining Instructor for a Bronze Pickaxe, then mine 1 Tin Ore and 1 Copper Ore.', hintType: 'object', ...TUTORIAL_COORDS.tinRock, highlightItems: ['bronze_pickaxe'] },
  { step: 15, stage: 5, title: 'Smelting Bronze', instruction: 'Smelt your Tin and Copper ores into a Bronze Bar at the Furnace, then talk to the Mining Instructor.', hintType: 'object', ...TUTORIAL_COORDS.furnace, highlightItems: ['tin_ore', 'copper_ore'] },
  { step: 16, stage: 5, title: 'Smithing a Dagger', instruction: 'Use your Bronze Bar on the Anvil to smith a Bronze Dagger, then pass through the east cavern gate.', hintType: 'object', ...TUTORIAL_COORDS.anvil, highlightItems: ['bronze_bar', 'hammer'] },
  { step: 17, stage: 6, title: 'Worn Equipment', instruction: 'Talk to the Combat Instructor, open the Worn Equipment tab, and equip your Bronze Dagger.', hintType: 'npc', npcTypeId: 'combat_instructor', ...TUTORIAL_COORDS.combatInstructor, highlightItems: ['bronze_dagger'] },
  { step: 18, stage: 6, title: 'Sword, Shield & Styles', instruction: 'Talk to the Combat Instructor for a Bronze Sword and Wooden Shield, equip them, and view the Combat Options tab.', hintType: 'tab', tab: 'combat', ...TUTORIAL_COORDS.combatInstructor, highlightItems: ['bronze_sword', 'wooden_shield'] },
  { step: 19, stage: 6, title: 'Melee Combat', instruction: 'Enter the Rat Cage gate and slay a Giant Rat with Melee, then return to the Combat Instructor.', hintType: 'tile', ...TUTORIAL_COORDS.ratGate },
  { step: 20, stage: 6, title: 'Ranged Safespotting', instruction: 'Equip your Shortbow and Bronze Arrows, shoot a Giant Rat from OUTSIDE the cage fence, then climb the exit ladder.', hintType: 'object', ...TUTORIAL_COORDS.cavernLadderUp, highlightItems: ['shortbow', 'bronze_arrow'] },
  { step: 21, stage: 7, title: 'Banking & Account Guide', instruction: 'Click a Bank Booth to inspect your 400-slot Bank, then pass the east door and talk to the Account Guide.', hintType: 'object', ...TUTORIAL_COORDS.bankBooth, focusNpcTypeId: 'account_guide', focusX: TUTORIAL_COORDS.accountGuide.x, focusZ: TUTORIAL_COORDS.accountGuide.z },
  { step: 22, stage: 7, title: 'To the Chapel', instruction: 'Exit the Bank building south and walk to the Prayer Chapel.', hintType: 'tile', ...TUTORIAL_COORDS.brotherBrace, focusNpcTypeId: 'brother_brace', focusX: TUTORIAL_COORDS.brotherBrace.x, focusZ: TUTORIAL_COORDS.brotherBrace.z },
  { step: 23, stage: 8, title: 'Prayer & Friends', instruction: 'Talk to Brother Brace, inspect both the Prayer and Friends tabs, then exit via the south-west chapel door.', hintType: 'npc', npcTypeId: 'brother_brace', ...TUTORIAL_COORDS.brotherBrace, highlightPrayer: 'thick_skin', focusNpcTypeId: 'brother_brace', focusX: TUTORIAL_COORDS.brotherBrace.x, focusZ: TUTORIAL_COORDS.brotherBrace.z },
  { step: 24, stage: 9, title: 'Magic & Wind Strike', instruction: 'Talk to the Magic Instructor, open the Magic Spellbook, and cast Wind Strike on a Chicken across the fence!', hintType: 'npc', npcTypeId: 'magic_instructor', ...TUTORIAL_COORDS.magicInstructor, highlightSpell: 'wind_strike', highlightItems: ['air_rune', 'mind_rune'], focusNpcTypeId: 'magic_instructor', focusX: TUTORIAL_COORDS.magicInstructor.x, focusZ: TUTORIAL_COORDS.magicInstructor.z },
  { step: 25, stage: 9, title: 'Welcome to Gielinor!', instruction: 'Tutorial Island complete! Explore the massive 1024x1024 F2P Gielinor continent, train 20 skills, complete 25 classic quests, dig up Clue Scrolls, and trade at the Grand Exchange.', hintType: 'none' },
] as const;

export function getTutorialHintArrow(step: TutorialStep): HintArrowState {
  const meta = TUTORIAL_STEPS[step] ?? TUTORIAL_STEPS[25];
  return {
    type: meta.hintType,
    npcTypeId: meta.npcTypeId,
    x: meta.x,
    z: meta.z,
    plane: meta.plane,
    tab: meta.tab,
    title: meta.title,
    instruction: meta.instruction,
    step,
    progressPct: Math.min(100, Math.round((step / 25) * 100)),
    highlightItems: meta.highlightItems ? [...meta.highlightItems] : undefined,
    highlightSpell: meta.highlightSpell,
    highlightPrayer: meta.highlightPrayer,
    focusNpcTypeId: meta.focusNpcTypeId,
    focusX: meta.focusX,
    focusZ: meta.focusZ,
  };
}

export const TUTORIAL_GRADUATION_KIT: readonly { itemId: string; qty: number }[] = [
  { itemId: 'bronze_axe', qty: 1 },
  { itemId: 'tinderbox', qty: 1 },
  { itemId: 'small_fishing_net', qty: 1 },
  { itemId: 'bronze_pickaxe', qty: 1 },
  { itemId: 'hammer', qty: 1 },
  { itemId: 'bronze_sword', qty: 1 },
  { itemId: 'wooden_shield', qty: 1 },
  { itemId: 'shortbow', qty: 1 },
  { itemId: 'bronze_arrow', qty: 25 },
  { itemId: 'air_rune', qty: 25 },
  { itemId: 'mind_rune', qty: 15 },
  { itemId: 'water_rune', qty: 6 },
  { itemId: 'earth_rune', qty: 4 },
  { itemId: 'body_rune', qty: 2 },
  { itemId: 'coins', qty: 25 },
  { itemId: 'bread', qty: 1 },
  { itemId: 'shrimps', qty: 1 },
] as const;
