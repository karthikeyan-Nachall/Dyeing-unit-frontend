import * as React from "react"
import { Clock } from "lucide-react"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface TimePickerProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  required?: boolean
}

export function TimePicker({ value, onChange, placeholder = "Select time", className, required }: TimePickerProps) {
  const [open, setOpen] = React.useState(false)
  
  // Generate minutes (00-59, increments of 5)
  // Explicitly include 00, 05, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55
  const minuteOptions = ["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"]

  // Parse the time value (HH:MM format)
  const parseTime = (timeString: string) => {
    if (!timeString) return { hours: "00", minutes: "00" }
    const [hours, minutes] = timeString.split(":")
    const parsedMinutes = minutes ? minutes.padStart(2, "0") : "00"
    // Ensure minutes value exists in minuteOptions, otherwise default to closest or "00"
    const validMinutes = minuteOptions.includes(parsedMinutes) ? parsedMinutes : "00"
    return { 
      hours: hours ? hours.padStart(2, "0") : "00", 
      minutes: validMinutes
    }
  }

  const { hours, minutes } = parseTime(value)
  
  // Ensure minutes value is valid (exists in minuteOptions)
  const validMinutes = minuteOptions.includes(minutes) ? minutes : "00"

  const handleHourChange = (newHour: string) => {
    onChange(`${newHour}:${validMinutes}`)
  }

  const handleMinuteChange = (newMinute: string) => {
    onChange(`${hours}:${newMinute}`)
  }

  const formatDisplayTime = (timeString: string) => {
    if (!timeString) return placeholder
    const [h, m] = timeString.split(":")
    const hour = parseInt(h)
    const isPM = hour >= 12
    const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour
    return `${displayHour}:${m} ${isPM ? 'PM' : 'AM'}`
  }

  // Generate hours (00-23)
  const hours24 = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, "0"))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-required={required}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground",
            className
          )}
        >
          <span className="flex items-center gap-2">
            <Clock className="h-4 w-4" />
            {value ? formatDisplayTime(value) : placeholder}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-4" align="start">
        <div className="flex flex-col gap-3">
          <div className="text-sm font-medium text-gray-700 mb-2">Select Time</div>
          <div className="flex items-center gap-2">
            {/* Hour Selector */}
            <div className="flex-1">
              <label className="text-xs text-gray-500 mb-1 block">Hour</label>
              <Select value={hours} onValueChange={handleHourChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="HH" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  {hours24.map((hour) => {
                    const hourNum = parseInt(hour)
                    const isPM = hourNum >= 12
                    const displayHour = hourNum === 0 ? 12 : hourNum > 12 ? hourNum - 12 : hourNum
                    return (
                      <SelectItem key={hour} value={hour}>
                        {displayHour.toString().padStart(2, "0")} {isPM ? 'PM' : 'AM'}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="text-2xl font-bold text-gray-400 pt-5">:</div>

            {/* Minute Selector */}
            <div className="flex-1">
              <label className="text-xs text-gray-500 mb-1 block">Minute</label>
              <Select value={validMinutes} onValueChange={handleMinuteChange}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="MM" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  {minuteOptions.map((minute) => (
                    <SelectItem key={minute} value={minute}>
                      {minute}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Current Selection */}
          {value && (
            <div className="mt-2 text-center">
              <div className="text-xs text-gray-500">Selected Time</div>
              <div className="text-lg font-semibold text-gray-900">
                {formatDisplayTime(value)}
              </div>
            </div>
          )}

          {/* Close Button */}
          <Button
            size="sm"
            onClick={() => setOpen(false)}
            className="mt-2"
          >
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

