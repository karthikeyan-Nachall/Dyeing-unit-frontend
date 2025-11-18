import { Outlet } from "react-router-dom"
import { Sidebar } from "./Sidebar"
import { useState } from "react"
import React from "react"

export function Layout() {
  const [collapsed, setCollapsed] = useState(false)

  const handleMainClick = (e: React.MouseEvent<HTMLElement>) => {
    // Don't collapse if clicking on interactive elements
    const target = e.target as HTMLElement
    const isInteractiveElement = 
      target.tagName === 'BUTTON' ||
      target.tagName === 'INPUT' ||
      target.tagName === 'SELECT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'A' ||
      target.closest('button') ||
      target.closest('input') ||
      target.closest('select') ||
      target.closest('textarea') ||
      target.closest('a') ||
      target.closest('[role="dialog"]') ||
      target.closest('[role="alertdialog"]') ||
      target.closest('[data-radix-portal]') ||
      target.getAttribute('data-state') === 'open'

    // Only collapse if sidebar is not already collapsed and not clicking on interactive elements
    if (!collapsed && !isInteractiveElement) {
      setCollapsed(true)
    }
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />
      <main 
        className="flex-1 overflow-y-auto"
        onClick={handleMainClick}
      >
        <Outlet />
      </main>
    </div>
  )
}


