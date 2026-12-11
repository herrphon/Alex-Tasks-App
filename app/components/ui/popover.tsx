import * as React from 'react'
import { Popover as PopoverPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

const Popover = PopoverPrimitive.Root
const PopoverTrigger = PopoverPrimitive.Trigger
const PopoverClose = PopoverPrimitive.Close

function PopoverContent({ className, align = 'end', sideOffset = 8, ...props }: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return <PopoverPrimitive.Portal><PopoverPrimitive.Content
    data-slot="popover-content" align={align} sideOffset={sideOffset} collisionPadding={12}
    className={cn('z-50 w-[330px] max-w-[calc(100vw-24px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto rounded-xl border bg-card p-4 text-card-foreground shadow-lg outline-none', className)}
    {...props}/></PopoverPrimitive.Portal>
}

export { Popover, PopoverTrigger, PopoverContent, PopoverClose }
