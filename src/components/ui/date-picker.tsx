import * as React from "react"
import { format, parseISO, isValid } from "date-fns"
import { Calendar as CalendarIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface DatePickerProps {
  value?: string // YYYY-MM-DD
  onChange?: (value: string) => void
  placeholder?: string
  className?: string
}

export function DatePicker({ value, onChange, placeholder = "Pick a date", className }: DatePickerProps) {
  const date = value ? parseISO(value) : undefined
  const [open, setOpen] = React.useState(false)

  const handleSelect = (selectedDate: Date) => {
    const formatted = format(selectedDate, "yyyy-MM-dd")
    onChange?.(formatted)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant={"outline"}
          className={cn(
            "w-full justify-start text-left font-normal h-9 px-3 text-xs border-slate-200 hover:border-teal-400 hover:bg-teal-50/30 transition-all",
            !value && "text-slate-400",
            className
          )}
        >
          <CalendarIcon className="mr-2 h-3.5 w-3.5 text-slate-400" />
          {date && isValid(date) ? format(date, "PPP") : <span>{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          selected={date && isValid(date) ? date : undefined}
          onSelect={handleSelect}
        />
      </PopoverContent>
    </Popover>
  )
}
