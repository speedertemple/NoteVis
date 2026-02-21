import { db } from './db'
import { newId, nowIso } from './ids'
import type { BoardNodeRecord, EntityRecord, LinkRecord } from './types'

/** Clear all data and insert example entities: Zelda cluster + Xbox cluster. */
export async function loadExampleData(): Promise<void> {
  const t = nowIso()

  await db.transaction('rw', db.entities, db.links, db.boardNodes, async () => {
    await db.entities.clear()
    await db.links.clear()
    await db.boardNodes.clear()

    const ids = {
      zelda: newId(),
      botw: newId(),
      oot: newId(),
      link: newId(),
      ganon: newId(),
      nintendo: newId(),
      actionAdv: newId(),
      metroid: newId(),
      mario: newId(),
      xbox: newId(),
      halo: newId(),
      gamePass: newId(),
      forza: newId(),
      starfield: newId(),
    }

    const entities: EntityRecord[] = [
      {
        id: ids.zelda,
        type: 'note',
        title: 'The Legend of Zelda',
        body: 'Nintendo’s action-adventure series. You play as [[Link]] and often fight [[Ganon]]. Main games include [[Breath of the Wild]] and [[Ocarina of Time]]. Made by [[Nintendo]].',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.botw,
        type: 'note',
        title: 'Breath of the Wild',
        body: 'Open-world [[The Legend of Zelda]] game. [[Link]] wakes up and explores Hyrule. Released on [[Nintendo]] Switch.',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.oot,
        type: 'note',
        title: 'Ocarina of Time',
        body: 'Classic [[The Legend of Zelda]] game. [[Link]] travels through time. [[Ganon]] is the main villain.',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.link,
        type: 'person',
        title: 'Link',
        body: 'Hero of [[The Legend of Zelda]]. Appears in [[Breath of the Wild]], [[Ocarina of Time]], and others.',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.ganon,
        type: 'person',
        title: 'Ganon',
        body: 'Main villain in many [[The Legend of Zelda]] games, including [[Ocarina of Time]].',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.nintendo,
        type: 'note',
        title: 'Nintendo',
        body: 'Company behind [[The Legend of Zelda]], [[Super Mario]], and [[Metroid]].',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.actionAdv,
        type: 'note',
        title: 'Action-Adventure',
        body: 'Genre that mixes exploration and combat. [[The Legend of Zelda]] and [[Metroid]] are examples.',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.metroid,
        type: 'note',
        title: 'Metroid',
        body: '[[Nintendo]] action-adventure series. Different from [[The Legend of Zelda]] but same [[Action-Adventure]] genre.',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.mario,
        type: 'note',
        title: 'Super Mario',
        body: '[[Nintendo]] platformer series. Same company as [[The Legend of Zelda]].',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.xbox,
        type: 'note',
        title: 'Xbox',
        body: 'Microsoft’s gaming brand. Includes [[Xbox Game Pass]], [[Halo]], [[Forza]], and [[Starfield]].',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.halo,
        type: 'note',
        title: 'Halo',
        body: 'Flagship [[Xbox]] shooter series. Master Chief, Cortana, and the rings.',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.gamePass,
        type: 'note',
        title: 'Xbox Game Pass',
        body: '[[Xbox]] subscription with games like [[Halo]] and [[Starfield]] day one.',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.forza,
        type: 'note',
        title: 'Forza',
        body: '[[Xbox]] racing series. Forza Motorsport and Forza Horizon.',
        createdAt: t,
        updatedAt: t,
      },
      {
        id: ids.starfield,
        type: 'note',
        title: 'Starfield',
        body: 'Bethesda space RPG on [[Xbox]] and PC. On [[Xbox Game Pass]] at launch.',
        createdAt: t,
        updatedAt: t,
      },
    ]

    const links: LinkRecord[] = [
      { id: newId(), fromId: ids.zelda, toId: ids.link, createdAt: t },
      { id: newId(), fromId: ids.zelda, toId: ids.ganon, createdAt: t },
      { id: newId(), fromId: ids.zelda, toId: ids.botw, createdAt: t },
      { id: newId(), fromId: ids.zelda, toId: ids.oot, createdAt: t },
      { id: newId(), fromId: ids.zelda, toId: ids.nintendo, createdAt: t },
      { id: newId(), fromId: ids.zelda, toId: ids.actionAdv, createdAt: t },
      { id: newId(), fromId: ids.botw, toId: ids.link, createdAt: t },
      { id: newId(), fromId: ids.botw, toId: ids.nintendo, createdAt: t },
      { id: newId(), fromId: ids.oot, toId: ids.link, createdAt: t },
      { id: newId(), fromId: ids.oot, toId: ids.ganon, createdAt: t },
      { id: newId(), fromId: ids.link, toId: ids.botw, createdAt: t },
      { id: newId(), fromId: ids.link, toId: ids.oot, createdAt: t },
      { id: newId(), fromId: ids.nintendo, toId: ids.mario, createdAt: t },
      { id: newId(), fromId: ids.nintendo, toId: ids.metroid, createdAt: t },
      { id: newId(), fromId: ids.actionAdv, toId: ids.metroid, createdAt: t },
      { id: newId(), fromId: ids.xbox, toId: ids.halo, createdAt: t },
      { id: newId(), fromId: ids.xbox, toId: ids.gamePass, createdAt: t },
      { id: newId(), fromId: ids.xbox, toId: ids.forza, createdAt: t },
      { id: newId(), fromId: ids.xbox, toId: ids.starfield, createdAt: t },
      { id: newId(), fromId: ids.gamePass, toId: ids.starfield, createdAt: t },
    ]

    const boardNodes: BoardNodeRecord[] = [
      { entityId: ids.zelda, x: 420, y: 320, updatedAt: t },
      { entityId: ids.botw, x: 120, y: 80, updatedAt: t },
      { entityId: ids.oot, x: 720, y: 80, updatedAt: t },
      { entityId: ids.link, x: 80, y: 380, updatedAt: t },
      { entityId: ids.ganon, x: 760, y: 380, updatedAt: t },
      { entityId: ids.nintendo, x: 420, y: 560, updatedAt: t },
      { entityId: ids.actionAdv, x: 180, y: 560, updatedAt: t },
      { entityId: ids.metroid, x: 660, y: 560, updatedAt: t },
      { entityId: ids.mario, x: 420, y: 720, updatedAt: t },
      { entityId: ids.xbox, x: 1100, y: 320, updatedAt: t },
      { entityId: ids.halo, x: 900, y: 120, updatedAt: t },
      { entityId: ids.gamePass, x: 1300, y: 120, updatedAt: t },
      { entityId: ids.forza, x: 880, y: 480, updatedAt: t },
      { entityId: ids.starfield, x: 1320, y: 480, updatedAt: t },
    ]

    await db.entities.bulkAdd(entities)
    await db.links.bulkAdd(links)
    await db.boardNodes.bulkAdd(boardNodes)
  })
}
