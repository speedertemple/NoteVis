import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import ReactFlow, { Background, Controls, type Edge, type Node, type NodeTypes, type ReactFlowInstance, SelectionMode } from 'reactflow'
import 'reactflow/dist/style.css'

import { db } from '../lib/db'
import type { ClumpId, EntityDraft, EntityId, EntityRecord } from '../lib/types'
import {
  addEntityToBoard,
  addLinkedToBoard,
  createClump,
  createEntity,
  createLink,
  createLinksFromBody,
  getSmartPosition,
  removeEntityFromBoard,
  runBoardLayout,
  updateBoardPosition,
  updateClump,
} from '../lib/actions'
import { computeLayout, getMainEntityIds } from '../lib/boardLayout'
import { uniqueUndirectedPairs } from '../lib/graph'

/** Pick source/target handle IDs so the edge connects at the closest side of each card. */
function getClosestHandles(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
): { sourceHandle: string; targetHandle: string } {
  const dx = targetX - sourceX
  const dy = targetY - sourceY
  const useHorizontal = Math.abs(dx) >= Math.abs(dy)
  const sourceHandle = useHorizontal
    ? (dx > 0 ? 'src-right' : 'src-left')
    : (dy > 0 ? 'src-bottom' : 'src-top')
  const targetHandle = useHorizontal
    ? (dx > 0 ? 'tgt-left' : 'tgt-right')
    : (dy > 0 ? 'tgt-top' : 'tgt-bottom')
  return { sourceHandle, targetHandle }
}

const LAYOUT_ANIMATION_MS = 420
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}
function lerpPos(
  a: { x: number; y: number },
  b: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}
import { ClumpBoxNode } from './nodes/ClumpBoxNode'
import { EntityCardNode } from './nodes/EntityCardNode'
import { EntityEditor } from '../components/EntityEditor'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'

export function BoardPage() {
  const navigate = useNavigate()
  const entities = useLiveQuery(() => db.entities.toArray(), [])
  const links = useLiveQuery(() => db.links.toArray(), [])
  const board = useLiveQuery(() => db.boardNodes.toArray(), [])
  const clumpsRaw = useLiveQuery(
    async () => {
      try {
        return await db.clumps.toArray()
      } catch {
        return []
      }
    },
    [],
  )
  const clumps = Array.isArray(clumpsRaw) ? clumpsRaw : []
  const isLoading = entities === undefined || links === undefined || board === undefined
  const entitiesList = entities ?? []
  const linksList = links ?? []
  const boardList = board ?? []

  const [showAddModal, setShowAddModal] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ nodeId: string; x: number; y: number } | null>(null)
  const [linkSourceId, setLinkSourceId] = useState<EntityId | null>(null)
  const [showCreateClumpModal, setShowCreateClumpModal] = useState(false)
  const [createClumpTitle, setCreateClumpTitle] = useState('')
  const [createClumpPendingIds, setCreateClumpPendingIds] = useState<EntityId[] | null>(null)
  const createClumpSubmittingRef = useRef(false)
  const [editingClumpId, setEditingClumpId] = useState<ClumpId | null>(null)
  const [editingClumpTitle, setEditingClumpTitle] = useState('')
  const [boardSearchQuery, setBoardSearchQuery] = useState('')
  const [boardSearchFocused, setBoardSearchFocused] = useState(false)
  const [arranging, setArranging] = useState(false)
  const boardSearchInputRef = useRef<HTMLInputElement>(null)
  const [layoutAnimation, setLayoutAnimation] = useState<{
    start: Map<EntityId, { x: number; y: number }>
    target: Map<EntityId, { x: number; y: number }>
    progress: number
  } | null>(null)
  const reactFlowRef = useRef<ReactFlowInstance | null>(null)
  const fitViewAfterLayoutRef = useRef(false)
  const layoutRafRef = useRef<number | null>(null)

  const entityById = useMemo(() => new Map(entitiesList.map((e) => [e.id, e] as const)), [entitiesList])
  const positionByEntityId = useMemo(
    () => new Map(boardList.map((b) => [b.entityId, { x: b.x, y: b.y }])),
    [boardList],
  )
  const displayPositionByEntityId = useMemo(() => {
    if (!layoutAnimation) return positionByEntityId
    const { start, target, progress } = layoutAnimation
    const t = easeOutCubic(progress)
    const out = new Map<EntityId, { x: number; y: number }>()
    for (const b of boardList) {
      const s = start.get(b.entityId)
      const tg = target.get(b.entityId)
      if (s && tg) out.set(b.entityId, lerpPos(s, tg, t))
      else out.set(b.entityId, { x: b.x, y: b.y })
    }
    return out
  }, [layoutAnimation, positionByEntityId, boardList])
  const boardSet = useMemo(() => new Set(boardList.map((b) => b.entityId)), [boardList])
  const mainEntityIds = useMemo(
    () => getMainEntityIds(boardList.map((b) => b.entityId), linksList),
    [boardList, linksList],
  )

  const openLinkPicker = useCallback((entityId: EntityId) => {
    setLinkSourceId(entityId)
  }, [])

  const openEditClumpModal = useCallback((clumpId: ClumpId) => {
    const clump = clumps.find((c) => c.id === clumpId)
    setEditingClumpId(clumpId)
    setEditingClumpTitle(clump?.title ?? '')
  }, [clumps])

  useEffect(() => {
    if (!fitViewAfterLayoutRef.current || boardList.length === 0) return
    fitViewAfterLayoutRef.current = false
    const t = setTimeout(() => reactFlowRef.current?.fitView({ padding: 0.2 }), 50)
    return () => clearTimeout(t)
  }, [boardList])

  useEffect(() => {
    if (!layoutAnimation) return
    const start = performance.now()
    const tick = () => {
      const elapsed = performance.now() - start
      const progress = Math.min(1, elapsed / LAYOUT_ANIMATION_MS)
      setLayoutAnimation((prev) => {
        if (!prev) return null
        if (progress >= 1) {
          runBoardLayout().then(() => {
            setArranging(false)
            fitViewAfterLayoutRef.current = true
          })
          return null
        }
        return { ...prev, progress }
      })
      if (progress < 1) layoutRafRef.current = requestAnimationFrame(tick)
    }
    layoutRafRef.current = requestAnimationFrame(tick)
    return () => {
      if (layoutRafRef.current != null) cancelAnimationFrame(layoutRafRef.current)
    }
  }, [layoutAnimation != null])

  const CARD_WIDTH = 260
  const CARD_HEIGHT = 220
  const CLUMP_PADDING = 24

  const clumpNodes: Node[] = useMemo(() => {
    try {
      if (!Array.isArray(clumps)) return []
      return clumps
        .map((clump) => {
          try {
            if (!clump || typeof clump !== 'object') return null
            const entityIds = Array.isArray(clump.entityIds) ? clump.entityIds : []
            const onBoard = entityIds.filter((id) => typeof id === 'string' && boardSet.has(id))
            if (onBoard.length === 0) return null
            const positions = onBoard
              .map((id) => displayPositionByEntityId.get(id))
              .filter((p): p is { x: number; y: number } => p != null && Number.isFinite(p.x) && Number.isFinite(p.y))
            if (positions.length === 0) return null
            const minX = Math.min(...positions.map((p) => p.x)) - CLUMP_PADDING
            const minY = Math.min(...positions.map((p) => p.y)) - CLUMP_PADDING
            const maxX = Math.max(...positions.map((p) => p.x + CARD_WIDTH)) + CLUMP_PADDING
            const maxY = Math.max(...positions.map((p) => p.y + CARD_HEIGHT)) + CLUMP_PADDING
            const width = maxX - minX
            const height = maxY - minY
            const CLUMP_TITLE_HEIGHT = 56
            if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(width) || !Number.isFinite(height)) return null
            return {
              id: `clump-${clump.id}`,
              type: 'clumpBox',
              position: { x: minX, y: minY - CLUMP_TITLE_HEIGHT },
              data: {
                title: String(clump?.title ?? ''),
                width,
                height: CLUMP_TITLE_HEIGHT,
                centerX: minX + width / 2,
                centerY: minY + height / 2,
                clumpId: clump.id,
                onEditTitle: openEditClumpModal,
              },
              draggable: false,
              selectable: false,
              connectable: false,
              zIndex: 0,
            } satisfies Node
          } catch {
            return null
          }
        })
        .filter(Boolean) as Node[]
    } catch {
      return []
    }
  }, [clumps, boardSet, displayPositionByEntityId, openEditClumpModal])

  const entityNodes: Node[] = useMemo(() => {
    return boardList
      .map((b) => {
        const e = entityById.get(b.entityId)
        if (!e) return null
        const pos = displayPositionByEntityId.get(b.entityId) ?? { x: b.x, y: b.y }
        return {
          id: e.id,
          type: 'entityCard',
          position: pos,
          data: {
            entity: e,
            allEntities: entitiesList,
            size: mainEntityIds.has(e.id) ? 'main' : 'small',
            onLinkClick: () => openLinkPicker(e.id),
            onOpenEntity: (id: EntityId) => navigate(`/entity/${id}`),
          },
          zIndex: 1,
        } satisfies Node
      })
      .filter(Boolean) as Node[]
  }, [boardList, entityById, entitiesList, mainEntityIds, openLinkPicker, displayPositionByEntityId])

  const nodes: Node[] = useMemo(
    () => [...clumpNodes, ...entityNodes],
    [clumpNodes, entityNodes],
  )

  const edges: Edge[] = useMemo(() => {
    const eligible = linksList.filter((l) => boardSet.has(l.fromId) && boardSet.has(l.toId))
    const pairs = uniqueUndirectedPairs(eligible)
    return pairs
      .filter(({ a, b }) => {
        const aMain = mainEntityIds.has(a)
        const bMain = mainEntityIds.has(b)
        return aMain !== bMain
      })
      .map(({ a, b }) => {
        const posA = displayPositionByEntityId.get(a)
        const posB = displayPositionByEntityId.get(b)
        const { sourceHandle, targetHandle } =
          posA && posB
            ? getClosestHandles(posA.x, posA.y, posB.x, posB.y)
            : { sourceHandle: 'src-right', targetHandle: 'tgt-left' }
        return {
          id: `${a}--${b}`,
          source: a,
          target: b,
          sourceHandle,
          targetHandle,
          type: 'smoothstep',
          animated: false,
          style: { stroke: 'rgba(161, 161, 170, 0.7)', strokeWidth: 1.5 },
        }
      })
  }, [linksList, boardSet, mainEntityIds, displayPositionByEntityId])

  const nodeTypes: NodeTypes = useMemo(
    () => ({
      entityCard: EntityCardNode,
      clumpBox: ClumpBoxNode,
    }),
    [],
  )

  const handleCreateClumpFromSelection = useCallback(() => {
    const selected = reactFlowRef.current
      ?.getNodes()
      .filter((n) => n.selected && n.type === 'entityCard') ?? []
    if (selected.length >= 2) {
      setCreateClumpPendingIds(selected.map((n) => n.id as EntityId))
      setCreateClumpTitle('')
      setShowCreateClumpModal(true)
    } else {
      window.alert('Select at least 2 cards first: drag a selection box on the canvas (use middle mouse button to pan).')
    }
  }, [])

  const handleCreateClumpSubmit = useCallback(async () => {
    if (!createClumpPendingIds || createClumpPendingIds.length < 2) return
    if (createClumpSubmittingRef.current) return

    const uniquePending = [...new Set(createClumpPendingIds)]
    const validPending = uniquePending.filter((id) => typeof id === 'string' && boardSet.has(id))
    const pendingSet = new Set(validPending)
    if (validPending.length < 2) {
      window.alert('Some selected cards are no longer on the board. Please select 2 or more cards that are currently on the board.')
      return
    }

    const duplicateClump = clumps.find((c) => {
      const existingSet = new Set(c.entityIds ?? [])
      if (existingSet.size !== pendingSet.size) return false
      for (const id of pendingSet) if (!existingSet.has(id)) return false
      return true
    })
    if (duplicateClump) {
      window.alert(`A clump with these exact cards already exists: "${duplicateClump.title || 'Untitled clump'}".\n\nUse that clump or edit its title by double‑clicking it.`)
      return
    }

    createClumpSubmittingRef.current = true
    try {
      await createClump(createClumpTitle.trim() || 'Untitled clump', validPending)
      setShowCreateClumpModal(false)
      setCreateClumpPendingIds(null)
      setCreateClumpTitle('')
    } catch (err) {
      console.error('Create clump failed:', err)
      window.alert('Could not create clump. Try refreshing the page. If it persists, clear site data for this app.')
    } finally {
      createClumpSubmittingRef.current = false
    }
  }, [createClumpPendingIds, createClumpTitle, boardSet, clumps])

  const handleCreateFromBoard = useCallback(
    async (draft: EntityDraft) => {
      const entity = await createEntity(draft)
      await createLinksFromBody(entity.id, draft.body, [...entitiesList, entity])
      const linksOut = await db.links.where('fromId').equals(entity.id).toArray()
      const toIds = linksOut.map((l) => l.toId)
      const pos = getSmartPosition(boardList, toIds)
      await addEntityToBoard(entity.id, pos)
      setShowAddModal(false)
    },
    [entitiesList, boardList],
  )

  const handleCloseContextMenu = useCallback(() => setContextMenu(null), [])

  const handleSaveClumpTitle = useCallback(async () => {
    if (!editingClumpId) return
    const newTitle = editingClumpTitle.trim() || 'Untitled clump'
    try {
      await updateClump(editingClumpId, { title: newTitle })
      setEditingClumpId(null)
      setEditingClumpTitle('')
    } catch (err) {
      console.error('Update clump title failed:', err)
      window.alert('Could not update clump title.')
    }
  }, [editingClumpId, editingClumpTitle])

  useEffect(() => {
    if (!contextMenu) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseContextMenu()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [contextMenu, handleCloseContextMenu])

  const linkPickerEntities = useMemo(() => {
    if (!linkSourceId) return []
    return entitiesList.filter((e) => e.id !== linkSourceId).sort((a, b) => (a.title || '').localeCompare(b.title || ''))
  }, [entitiesList, linkSourceId])

  const clumpSearchItems = useMemo(() => {
    const q = boardSearchQuery.trim().toLowerCase()
    if (!q) return []
    return clumps
      .filter((c) => (c.title || '').toLowerCase().includes(q))
      .filter((c) => {
        const onBoard = (c.entityIds ?? []).filter((id) => boardSet.has(id))
        return onBoard.length > 0
      })
      .map((c) => {
        const entityIds = Array.isArray(c.entityIds) ? c.entityIds : []
        const onBoard = entityIds.filter((id) => boardSet.has(id))
        const positions = onBoard
          .map((id) => displayPositionByEntityId.get(id))
          .filter((p): p is { x: number; y: number } => p != null && Number.isFinite(p.x) && Number.isFinite(p.y))
        if (positions.length === 0) return null
        const minX = Math.min(...positions.map((p) => p.x))
        const minY = Math.min(...positions.map((p) => p.y))
        const maxX = Math.max(...positions.map((p) => p.x + CARD_WIDTH))
        const maxY = Math.max(...positions.map((p) => p.y + CARD_HEIGHT))
        const width = maxX - minX
        const height = maxY - minY
        return { id: c.id, title: c.title || 'Untitled clump', centerX: minX + width / 2, centerY: minY + height / 2 }
      })
      .filter((x): x is NonNullable<typeof x> => x != null)
      .slice(0, 8)
  }, [clumps, boardSet, boardSearchQuery, displayPositionByEntityId])

  const boardSearchResults = useMemo(() => {
    const q = boardSearchQuery.trim().toLowerCase()
    if (!q) return { entities: [] as EntityRecord[], clumps: [] as { id: ClumpId; title: string; centerX: number; centerY: number }[] }
    const entities = entitiesList
      .filter((e) => boardSet.has(e.id))
      .filter(
        (e) =>
          (e.title || '').toLowerCase().includes(q) ||
          (e.body || '').toLowerCase().includes(q) ||
          (e.eventDate ?? '').toLowerCase().includes(q),
      )
      .slice(0, 8)
    return { entities, clumps: clumpSearchItems }
  }, [entitiesList, boardSet, boardSearchQuery, clumpSearchItems])

  const centerViewOnEntity = useCallback(
    (entityId: EntityId) => {
      const pos = displayPositionByEntityId.get(entityId)
      if (!pos || !reactFlowRef.current) return
      const centerX = pos.x + 130
      const centerY = pos.y + 100
      reactFlowRef.current.setCenter(centerX, centerY, { duration: 300 })
      setBoardSearchQuery('')
      setBoardSearchFocused(false)
      boardSearchInputRef.current?.blur()
    },
    [displayPositionByEntityId],
  )

  const centerViewOnClump = useCallback((centerX: number, centerY: number) => {
    if (!reactFlowRef.current) return
    reactFlowRef.current.setCenter(centerX, centerY, { duration: 300 })
    setBoardSearchQuery('')
    setBoardSearchFocused(false)
    boardSearchInputRef.current?.blur()
  }, [])

  return (
      <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-0 max-w-md">
          <Input
            ref={boardSearchInputRef}
            type="search"
            value={boardSearchQuery}
            onChange={(e) => setBoardSearchQuery(e.target.value)}
            onFocus={() => setBoardSearchFocused(true)}
            onBlur={() => setTimeout(() => setBoardSearchFocused(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const { entities, clumps } = boardSearchResults
                if (entities.length > 0) {
                  e.preventDefault()
                  centerViewOnEntity(entities[0].id)
                } else if (clumps.length > 0) {
                  e.preventDefault()
                  centerViewOnClump(clumps[0].centerX, clumps[0].centerY)
                }
              }
              if (e.key === 'Escape') {
                setBoardSearchQuery('')
                boardSearchInputRef.current?.blur()
              }
            }}
            placeholder="Search board…"
            className="rounded-xl bg-zinc-800/90 text-sm"
            aria-label="Search board and center view"
          />
          {(boardSearchFocused || boardSearchQuery.trim()) &&
          (boardSearchResults.entities.length > 0 || boardSearchResults.clumps.length > 0 || boardSearchQuery.trim()) ? (
            <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-auto rounded-xl border border-white/10 bg-zinc-900 py-1 shadow-xl">
              {boardSearchResults.entities.length === 0 && boardSearchResults.clumps.length === 0 ? (
                <p className="px-3 py-2 text-xs text-zinc-500">No matching cards or clumps on board</p>
              ) : (
                <ul className="py-0.5">
                  {boardSearchResults.entities.map((e) => (
                    <li key={`entity-${e.id}`}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700/80 focus:bg-zinc-700/80 focus:outline-none"
                        onMouseDown={(ev) => ev.preventDefault()}
                        onClick={() => centerViewOnEntity(e.id)}
                      >
                        <span className="font-medium">{e.title || '(untitled)'}</span>
                        {e.type !== 'note' ? (
                          <span className="ml-2 text-xs text-zinc-500">{e.type}</span>
                        ) : null}
                        {e.type === 'event' && e.eventDate ? (
                          <span className="ml-2 text-xs text-zinc-500">{e.eventDate}</span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                  {boardSearchResults.clumps.map((c) => (
                    <li key={`clump-${c.id}`}>
                      <button
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700/80 focus:bg-zinc-700/80 focus:outline-none"
                        onMouseDown={(ev) => ev.preventDefault()}
                        onClick={() => centerViewOnClump(c.centerX, c.centerY)}
                      >
                        <span className="font-medium">{c.title}</span>
                        <span className="ml-2 text-xs text-zinc-500">clump</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
        <p className="hidden sm:block text-sm text-zinc-500 shrink-0">
          Click a card to open · Right-click for options
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            disabled={boardList.length === 0}
            onClick={handleCreateClumpFromSelection}
            title="Select 2+ cards by dragging a box, then click to create a titled clump"
          >
            Create clump
          </Button>
          <Button
            variant="secondary"
            disabled={boardList.length === 0 || arranging}
            onClick={() => {
              if (boardList.length === 0 || arranging) return
              setArranging(true)
              const start = new Map(boardList.map((b) => [b.entityId, { x: b.x, y: b.y }]))
              const target = computeLayout(boardList, linksList)
              setLayoutAnimation({ start, target, progress: 0 })
            }}
          >
            {arranging ? 'Arranging…' : 'Arrange by links'}
          </Button>
          <Button variant="primary" onClick={() => setShowAddModal(true)}>
            Add note / person / event
          </Button>
        </div>
      </div>

      <div className="relative h-[70vh] overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/80 shadow-xl">
        {isLoading ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-zinc-900/90">
            <p className="text-sm text-zinc-400">Loading board…</p>
          </div>
        ) : null}
        {!isLoading && entityNodes.length === 0 ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-zinc-900/50 p-6">
            <p className="max-w-sm text-center text-sm text-zinc-400">
              No cards on the board yet. Add a note, person, or event above, or pin items from the Library.
            </p>
            <Button variant="primary" onClick={() => setShowAddModal(true)}>
              Add note / person / event
            </Button>
          </div>
        ) : null}
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={{ type: 'default' }}
          minZoom={0.05}
          maxZoom={2}
          selectionOnDrag
          selectionMode={SelectionMode.Partial}
          panOnDrag={[2]}
          onInit={(instance) => {
            reactFlowRef.current = instance
          }}
          onNodeDragStop={async (_evt, node) => {
            if (node.type === 'entityCard') await updateBoardPosition(node.id, node.position.x, node.position.y)
          }}
          onNodeClick={(_evt, node) => {
            if (node.type === 'entityCard') navigate(`/entity/${node.id}`)
          }}
          onNodeContextMenu={(evt, node) => {
            if (node.type !== 'entityCard') return
            evt.preventDefault()
            setContextMenu({ nodeId: node.id, x: evt.clientX, y: evt.clientY })
          }}
          onPaneClick={handleCloseContextMenu}
          onPaneContextMenu={(evt) => evt.preventDefault()}
        >
          <Background gap={24} size={1} color="rgba(255,255,255,0.12)" />
          <Controls />
        </ReactFlow>
      </div>

      {contextMenu ? (
        <>
          <div className="fixed inset-0 z-40" onClick={handleCloseContextMenu} aria-hidden="true" />
          <div
            className="fixed z-50 min-w-[160px] rounded-xl border border-white/10 bg-zinc-800 py-1 shadow-xl transition-opacity duration-150"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700"
              onClick={() => {
                navigate(`/entity/${contextMenu.nodeId}`)
                handleCloseContextMenu()
              }}
            >
              Open
            </button>
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700"
              onClick={() => {
                setLinkSourceId(contextMenu.nodeId)
                handleCloseContextMenu()
              }}
            >
              Link to…
            </button>
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-sm text-zinc-200 hover:bg-zinc-700"
              onClick={async () => {
                const added = await addLinkedToBoard(contextMenu.nodeId)
                handleCloseContextMenu()
                if (added > 0) {
                  await runBoardLayout()
                }
              }}
            >
              Add linked to board
            </button>
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-sm text-red-400 hover:bg-red-950/50"
              onClick={async () => {
                await removeEntityFromBoard(contextMenu.nodeId)
                handleCloseContextMenu()
              }}
            >
              Remove from board
            </button>
          </div>
        </>
      ) : null}

      <Modal open={showAddModal} onClose={() => setShowAddModal(false)} title="Add to board">
        <EntityEditor
          mode="create"
          onCancel={() => setShowAddModal(false)}
          onSave={handleCreateFromBoard}
          allEntities={entitiesList}
        />
      </Modal>

      <Modal
        open={showCreateClumpModal}
        onClose={() => {
          setShowCreateClumpModal(false)
          setCreateClumpPendingIds(null)
          createClumpSubmittingRef.current = false
        }}
        title="Create clump"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleCreateClumpSubmit()
          }}
        >
          <p className="mb-3 text-sm text-zinc-400">
            Give this group a title. New cards linked to any card in the clump will be added to it automatically.
          </p>
          <Input
            value={createClumpTitle}
            onChange={(e) => setCreateClumpTitle(e.target.value)}
            placeholder="Clump title"
            autoComplete="off"
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setShowCreateClumpModal(false)
                setCreateClumpPendingIds(null)
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={editingClumpId !== null}
        onClose={() => {
          setEditingClumpId(null)
          setEditingClumpTitle('')
        }}
        title="Edit clump title"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleSaveClumpTitle()
          }}
        >
          <Input
            value={editingClumpTitle}
            onChange={(e) => setEditingClumpTitle(e.target.value)}
            placeholder="Clump title"
            autoComplete="off"
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setEditingClumpId(null)
                setEditingClumpTitle('')
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={linkSourceId !== null}
        onClose={() => setLinkSourceId(null)}
        title="Link to…"
      >
        <div className="max-h-80 overflow-y-auto">
          {linkPickerEntities.length === 0 ? (
            <p className="text-sm text-zinc-400">No other entities to link to.</p>
          ) : (
            <ul className="space-y-1">
              {linkPickerEntities.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-zinc-200 hover:bg-zinc-700"
                    onClick={async () => {
                      if (linkSourceId) await createLink(linkSourceId, e.id)
                      setLinkSourceId(null)
                    }}
                  >
                    <span className="text-zinc-500">{e.type}</span> {e.title || '(untitled)'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      <div className="rounded-2xl border border-white/10 bg-zinc-900/80 p-4 shadow-xl">
        <div className="mb-2 text-sm font-semibold text-zinc-200">Pinned to board</div>
        <div className="flex flex-wrap gap-2">
          {[...entityNodes]
            .sort((a, b) => {
              const ea = (a.data as { entity: EntityRecord }).entity
              const eb = (b.data as { entity: EntityRecord }).entity
              return (ea?.title || '').localeCompare(eb?.title || '')
            })
            .map((n) => {
            const e = (n.data as { entity: EntityRecord }).entity
            return (
              <div key={e.id} className="flex items-center gap-2 rounded-full border border-white/10 bg-zinc-800 px-3 py-1">
                <Link to={`/entity/${e.id}`} className="text-xs font-semibold text-zinc-200 hover:text-amber-300 hover:underline">
                  {e.title}
                </Link>
                <button
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-200"
                  onClick={async () => removeEntityFromBoard(e.id)}
                  title="Remove from board"
                >
                  ✕
                </button>
              </div>
            )
          })}
          {entityNodes.length === 0 ? (
            <p className="text-sm text-zinc-500">No cards yet. Use <strong className="text-zinc-400">Add note / person / event</strong> above to create one, or add from the Library.</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
