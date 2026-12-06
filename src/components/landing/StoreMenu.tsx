'use client'
import { useRef } from 'react'
import { Menu } from 'lucide-react'

const sections = [
  ['inicio', 'Início'],
  ['produtos', 'Produtos'],
  ['servicos', 'Banho e tosa'],
  ['planos', 'Planos'],
  ['marcas', 'Marcas'],
  ['blog', 'Blog'],
  ['nossa-historia', 'Nossa história'],
  ['contato', 'Contato'],
]
export function StoreMenu({
  navigate,
  register,
  hidden = [],
}: {
  hidden?: string[]
  navigate: (id: string) => void
  register?: () => void
}) {
  const root = useRef<HTMLDetailsElement>(null)
  function close() {
    if (root.current) root.current.open = false
  }
  return (
    <details
      ref={root}
      className="mp-more"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          close()
          root.current?.querySelector('summary')?.focus()
        }
      }}
    >
      <summary aria-label="Menu de seções">
        <Menu size={21} />
      </summary>
      <nav aria-label="Todas as seções">
        {sections.filter(([id])=>!hidden.includes(id)).map(([id, label]) => (
          <a
            key={id}
            href={'#' + id}
            onClick={(e) => {
              e.preventDefault()
              close()
              navigate(id)
            }}
          >
            {label}
          </a>
        ))}
        {register && (
          <button
            className="mp-register-more"
            onClick={() => {
              close()
              register()
            }}
          >
            Cadastrar
          </button>
        )}
      </nav>
    </details>
  )
}
