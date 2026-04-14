import * as React from "react"
import { Clock } from "lucide-react"
import { Button } from "./ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover"
import { cn } from "@/lib/utils"

interface TimePickerProps {
  value?: string // HH:MM (24h format)
  onChange: (value: string) => void
  placeholder?: string
  className?: string
}

export function TimePicker({ value, onChange, placeholder = "Select time", className }: TimePickerProps) {
  const [open, setOpen] = React.useState(false)

  // Parse initial values
  const initialTime = value ? value.split(':') : ['12', '00']
  const initialHour24 = parseInt(initialTime[0]) || 0
  const initialMinute = initialTime[1] || '00'

  // Convert 24h to 12h for UI
  const get12hInfo = (h24: number) => {
    const period = h24 >= 12 ? 'PM' : 'AM'
    let h12 = h24 % 12
    h12 = h12 === 0 ? 12 : h12
    return { h12, period }
  }

  const info = get12hInfo(initialHour24)
  const [hour, setHour] = React.useState(info.h12.toString())
  const [period, setPeriod] = React.useState(info.period)
  const [minute, setMinute] = React.useState(initialMinute)

  // Update internal state when value prop changes
  React.useEffect(() => {
    if (value) {
      const parts = value.split(':')
      const h24 = parseInt(parts[0]) || 0
      const min = parts[1] || '00'
      const { h12, period: p } = get12hInfo(h24)
      setHour(h12.toString())
      setPeriod(p)
      setMinute(min)
    }
  }, [value])

  const handleDone = () => {
    let h24 = parseInt(hour)
    if (period === 'PM' && h24 < 12) h24 += 12
    if (period === 'AM' && h24 === 12) h24 = 0

    const formattedHour = h24.toString().padStart(2, '0')
    const formattedMinute = minute.padStart(2, '0')
    onChange(`${formattedHour}:${formattedMinute}`)
    setOpen(false)
  }

  // Display value in UI
  const displayValue = value ? (() => {
    const parts = value.split(':')
    const h24 = parseInt(parts[0]) || 0
    const { h12, period: p } = get12hInfo(h24)
    return `${h12}:${parts[1]} ${p}`
  })() : null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className={cn(
            "spreadsheet-input-compact w-full text-left transition-all",
            !value && "text-gray-400",
            className
          )}
        >
          {displayValue || placeholder}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-4 bg-white shadow-xl rounded-xl border border-gray-100" align="start">
        <div className="mb-4" style={{ padding: '10px' }}>
          <h4 className="font-bold text-blue-600 text-sm mb-4 bg-blue-50/50 inline-block px-2 py-0.5 rounded">Select Time</h4>

          <div className="flex items-center gap-2" style={{ padding: '5px' }}>
            <div className="flex-1">
              <label className="text-[10px] uppercase tracking-wider text-gray-400 font-bold mb-1 block">Hour</label>
              <select
                className="w-full h-10 rounded-lg border border-gray-100 bg-gray-50/50 px-2 py-1 text-sm outline-none focus:border-blue-500 transition-all appearance-none cursor-pointer"
                value={`${hour} ${period}`}
                onChange={(e) => {
                  const [h, p] = e.target.value.split(' ')
                  setHour(h)
                  setPeriod(p)
                }}
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (
                  <React.Fragment key={h}>
                    <option value={`${h} AM`}>{h} AM</option>
                  </React.Fragment>
                ))}
                {Array.from({ length: 12 }, (_, i) => i + 1).map(h => (
                  <React.Fragment key={h + 12}>
                    <option value={`${h} PM`}>{h} PM</option>
                  </React.Fragment>
                ))}
              </select>
            </div>

            <div className="text-gray-300 font-bold mt-5 text-xl">:</div>

            <div className="flex-1">
              <label className="text-[10px] uppercase tracking-wider text-gray-400 font-bold mb-1 block">Minute</label>
              <select
                className="w-full h-10 rounded-lg border border-gray-100 bg-gray-50/50 px-2 py-1 text-sm outline-none focus:border-blue-500 transition-all appearance-none cursor-pointer"
                value={minute}
                onChange={(e) => setMinute(e.target.value)}
              >
                {Array.from({ length: 12 }, (_, i) => i * 5).map(m => {
                  const displayM = m.toString().padStart(2, '0')
                  return <option key={displayM} value={displayM}>{displayM}</option>
                })}
              </select>
            </div>
          </div>
        </div>

        <Button onClick={handleDone} className="w-full h-10 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold transition-all shadow-md active:scale-95" >
          Done
        </Button>
      </PopoverContent>
    </Popover>
  )
}
