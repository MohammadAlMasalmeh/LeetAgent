'use client'

import { useMemo, useState } from 'react'

type TreeNode = {
  name: string
  path: string
  children: TreeNode[]
  isFile: boolean
}

function buildTree(paths: string[]): TreeNode {
  const root: TreeNode = { name: '', path: '', children: [], isFile: false }
  const sorted = [...paths].sort()
  for (const full of sorted) {
    const parts = full.split('/').filter(Boolean)
    let node = root
    let accum = ''
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      accum = accum ? `${accum}/${part}` : part
      const isFile = i === parts.length - 1
      let child = node.children.find((c) => c.name === part)
      if (!child) {
        child = { name: part, path: accum, children: [], isFile }
        node.children.push(child)
      }
      node = child
    }
  }
  // sort: folders first, then files, alpha
  const sortRec = (n: TreeNode) => {
    n.children.sort((a, b) => {
      if (a.isFile !== b.isFile) return a.isFile ? 1 : -1
      return a.name.localeCompare(b.name)
    })
    n.children.forEach(sortRec)
  }
  sortRec(root)
  return root
}

type Props = {
  files: string[]
  activePath: string | null
  dirtyPaths: Set<string>
  onSelect: (path: string) => void
  loading?: boolean
}

export function FileTree({ files, activePath, dirtyPaths, onSelect, loading }: Props) {
  const tree = useMemo(() => buildTree(files), [files])
  return (
    <div className="h-full overflow-auto bg-[var(--lc-page)] py-1 font-mono text-[12px]">
      {loading && <div className="px-3 py-2 text-[var(--lc-text-muted)]">Loading files…</div>}
      {!loading && files.length === 0 && (
        <div className="px-3 py-2 text-[var(--lc-text-muted)]">No files</div>
      )}
      {tree.children.map((child) => (
        <TreeRow
          key={child.path}
          node={child}
          depth={0}
          activePath={activePath}
          dirtyPaths={dirtyPaths}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}

function TreeRow({
  node,
  depth,
  activePath,
  dirtyPaths,
  onSelect,
}: {
  node: TreeNode
  depth: number
  activePath: string | null
  dirtyPaths: Set<string>
  onSelect: (p: string) => void
}) {
  const [open, setOpen] = useState(depth < 1)
  const isActive = activePath === node.path
  const isDirty = dirtyPaths.has(node.path)
  const pad = { paddingLeft: 6 + depth * 12 }

  if (node.isFile) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(node.path)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onSelect(node.path)
          }
        }}
        className={`flex cursor-pointer items-center gap-1 py-[3px] pr-2 hover:bg-[var(--lc-row-hover)] ${
          isActive ? 'bg-[var(--lc-row-hover)] text-[var(--lc-text)]' : 'text-[var(--lc-text-secondary)]'
        }`}
        style={pad}
        title={node.path}
      >
        <span className="w-3 shrink-0" />
        <span className="truncate">{node.name}</span>
        {isDirty && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--lc-brand)]" />}
      </div>
    )
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setOpen((v) => !v)
          }
        }}
        className="flex cursor-pointer items-center gap-1 py-[3px] pr-2 text-[var(--lc-text-secondary)] hover:bg-[var(--lc-row-hover)]"
        style={pad}
        title={node.path}
      >
        <span className="inline-block w-3 shrink-0 text-[var(--lc-text-muted)]">{open ? '▾' : '▸'}</span>
        <span className="truncate text-[var(--lc-text)]">{node.name}</span>
      </div>
      {open &&
        node.children.map((c) => (
          <TreeRow
            key={c.path}
            node={c}
            depth={depth + 1}
            activePath={activePath}
            dirtyPaths={dirtyPaths}
            onSelect={onSelect}
          />
        ))}
    </div>
  )
}
