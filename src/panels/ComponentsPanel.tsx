import { motion } from 'motion/react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from '@/components/ui/attachment';
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Bubble, BubbleContent, BubbleGroup } from '@/components/ui/bubble';
import { Button } from '@/components/ui/button';
import { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from '@/components/ui/button-group';
import { Calendar } from '@/components/ui/calendar';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { Checkbox } from '@/components/ui/checkbox';
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from '@/components/ui/code-block';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { DirectionProvider } from '@/components/ui/direction';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from '@/components/ui/field';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from '@/components/ui/input-otp';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from '@/components/ui/item';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { Label } from '@/components/ui/label';
import { Marker, MarkerContent, MarkerIcon } from '@/components/ui/marker';
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from '@/components/ui/menubar';
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from '@/components/ui/message';
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@/components/ui/message-scroller';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from '@/components/ui/navigation-menu';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Progress } from '@/components/ui/progress';
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from '@/components/ui/questionnaire';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { Slider } from '@/components/ui/slider';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Toaster, toast } from '@/components/ui/toast';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from '@/components/ui/trace';

const chartData = [
  { month: 'Jan', commits: 42 },
  { month: 'Feb', commits: 68 },
  { month: 'Mar', commits: 55 },
  { month: 'Apr', commits: 91 },
];
const chartConfig = {
  commits: { label: 'Commits', color: 'var(--chart-1)' },
} satisfies ChartConfig;
const frameworks = ['Rsbuild', 'Tauri', 'Bun', 'Drizzle', 'Dockview'];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.35 }}
      className="grid gap-3"
    >
      <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      <div className="flex flex-wrap items-start gap-4">{children}</div>
    </motion.section>
  );
}

export function ComponentsPanel() {
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [progress, setProgress] = useState(66);

  return (
    <div className="h-full overflow-auto bg-background p-4 text-foreground">
      <Toaster />
      <div className="mx-auto grid max-w-4xl gap-8 pb-8">
        <p className="text-sm text-muted-foreground">
          Every shadcn/ui component (Base UI, Nova style), imported and rendered live.
        </p>

        <Section title="Actions & feedback">
          <Button>Button</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="destructive">Destructive</Button>
          <ButtonGroup>
            <Button variant="outline">Left</Button>
            <ButtonGroupSeparator />
            <ButtonGroupText>Group</ButtonGroupText>
            <Button variant="outline">Right</Button>
          </ButtonGroup>
          <Badge>Badge</Badge>
          <Badge variant="outline">Outline</Badge>
          <Toggle aria-label="Toggle">Toggle</Toggle>
          <ToggleGroup defaultValue={['a']}>
            <ToggleGroupItem value="a">A</ToggleGroupItem>
            <ToggleGroupItem value="b">B</ToggleGroupItem>
          </ToggleGroup>
          <Spinner />
          <Skeleton className="h-9 w-32" />
          <KbdGroup>
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
          <Button
            variant="outline"
            onClick={() => toast.add({ title: 'Toast', description: 'Base UI toast from shadcn.' })}
          >
            Show toast
          </Button>
          <div className="grid w-64 gap-2">
            <Progress value={progress} />
            <Slider
              value={[progress]}
              onValueChange={(value) => setProgress(Array.isArray(value) ? value[0] : value)}
            />
          </div>
          <Alert className="w-full max-w-md">
            <AlertTitle>Alert</AlertTitle>
            <AlertDescription>All 63 shadcn components are in the project.</AlertDescription>
          </Alert>
        </Section>

        <Section title="Forms">
          <div className="grid gap-2">
            <Label htmlFor="gallery-input">Input</Label>
            <Input id="gallery-input" placeholder="Type here…" />
          </div>
          <Textarea placeholder="Textarea…" className="w-56" />
          <InputGroup className="w-64">
            <InputGroupAddon>
              <InputGroupText>https://</InputGroupText>
            </InputGroupAddon>
            <InputGroupInput placeholder="dockflow.dev" />
            <InputGroupAddon align="inline-end">
              <InputGroupButton>Go</InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <span className="flex items-center gap-2 text-sm">
            <Checkbox defaultChecked /> Checkbox
          </span>
          <span className="flex items-center gap-2 text-sm">
            <Switch defaultChecked /> Switch
          </span>
          <RadioGroup defaultValue="one" className="flex gap-4">
            <span className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="one" /> One
            </span>
            <span className="flex items-center gap-2 text-sm">
              <RadioGroupItem value="two" /> Two
            </span>
          </RadioGroup>
          <Select>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Select…" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Stack</SelectLabel>
                {frameworks.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <NativeSelect>
            <NativeSelectOption value="a">Native select</NativeSelectOption>
            <NativeSelectOption value="b">Option B</NativeSelectOption>
          </NativeSelect>
          <Combobox items={frameworks}>
            <ComboboxInput placeholder="Combobox…" />
            <ComboboxContent>
              <ComboboxEmpty>No results</ComboboxEmpty>
              <ComboboxList>
                {(item: string) => (
                  <ComboboxItem key={item} value={item}>
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          <InputOTP maxLength={6}>
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
            </InputOTPGroup>
            <InputOTPSeparator />
            <InputOTPGroup>
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
          <FieldSet className="w-72">
            <FieldLegend>Field set</FieldLegend>
            <FieldGroup>
              <Field>
                <FieldLabel>Field label</FieldLabel>
                <Input placeholder="Field input" />
                <FieldDescription>Field description text.</FieldDescription>
              </Field>
              <FieldSeparator />
              <Field>
                <FieldLabel>Second field</FieldLabel>
                <Input placeholder="More…" />
              </Field>
            </FieldGroup>
          </FieldSet>
          <Questionnaire className="w-80">
            <QuestionnaireProgress />
            <QuestionnaireItem name="runtime">
              <QuestionnaireTitle>Questionnaire</QuestionnaireTitle>
              <QuestionnaireDescription>Pick a runtime.</QuestionnaireDescription>
              <QuestionnaireChoices>
                <QuestionnaireChoice value="bun">Bun</QuestionnaireChoice>
                <QuestionnaireChoice value="node">Node</QuestionnaireChoice>
              </QuestionnaireChoices>
            </QuestionnaireItem>
            <QuestionnaireActions>
              <QuestionnairePrevious />
              <QuestionnaireNext />
              <QuestionnaireSubmit />
            </QuestionnaireActions>
          </Questionnaire>
        </Section>

        <Section title="Overlays & menus">
          <Dialog>
            <DialogTrigger render={<Button variant="outline" />}>Dialog</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Dialog title</DialogTitle>
                <DialogDescription>shadcn dialog on Base UI.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button>OK</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <AlertDialog>
            <AlertDialogTrigger render={<Button variant="outline" />}>
              Alert dialog
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>This is an alert dialog.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction>Continue</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Sheet>
            <SheetTrigger render={<Button variant="outline" />}>Sheet</SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Sheet</SheetTitle>
                <SheetDescription>Slide-over panel.</SheetDescription>
              </SheetHeader>
              <SheetFooter>
                <Button>Done</Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
          <Drawer>
            <DrawerTrigger render={<Button variant="outline" />}>Drawer</DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Drawer</DrawerTitle>
                <DrawerDescription>Bottom drawer.</DrawerDescription>
              </DrawerHeader>
              <DrawerFooter>
                <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>
              </DrawerFooter>
            </DrawerContent>
          </Drawer>
          <Popover>
            <PopoverTrigger render={<Button variant="outline" />}>Popover</PopoverTrigger>
            <PopoverContent>
              <PopoverHeader>
                <PopoverTitle>Popover</PopoverTitle>
                <PopoverDescription>Popover content.</PopoverDescription>
              </PopoverHeader>
            </PopoverContent>
          </Popover>
          <HoverCard>
            <HoverCardTrigger render={<Button variant="link" />}>Hover card</HoverCardTrigger>
            <HoverCardContent>Hover card content.</HoverCardContent>
          </HoverCard>
          <Tooltip>
            <TooltipTrigger render={<Button variant="outline" />}>Tooltip</TooltipTrigger>
            <TooltipContent>Tooltip content</TooltipContent>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>
              Dropdown menu
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuGroup>
                <DropdownMenuLabel>Menu</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem>Item one</DropdownMenuItem>
              <DropdownMenuItem>Item two</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <ContextMenu>
            <ContextMenuTrigger className="flex h-20 w-48 items-center justify-center rounded-md border border-dashed border-border text-sm">
              Right-click me
            </ContextMenuTrigger>
            <ContextMenuContent>
              <ContextMenuItem>Context item</ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem>Another item</ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
          <Menubar>
            <MenubarMenu>
              <MenubarTrigger>File</MenubarTrigger>
              <MenubarContent>
                <MenubarItem>New</MenubarItem>
                <MenubarSeparator />
                <MenubarItem>Save</MenubarItem>
              </MenubarContent>
            </MenubarMenu>
            <MenubarMenu>
              <MenubarTrigger>Edit</MenubarTrigger>
              <MenubarContent>
                <MenubarItem>Undo</MenubarItem>
              </MenubarContent>
            </MenubarMenu>
          </Menubar>
          <NavigationMenu>
            <NavigationMenuList>
              <NavigationMenuItem>
                <NavigationMenuTrigger>Navigation</NavigationMenuTrigger>
                <NavigationMenuContent>
                  <NavigationMenuLink href="#gallery">Gallery link</NavigationMenuLink>
                </NavigationMenuContent>
              </NavigationMenuItem>
            </NavigationMenuList>
          </NavigationMenu>
          <Command className="w-72 rounded-lg border border-border">
            <CommandInput placeholder="Command palette…" />
            <CommandList>
              <CommandEmpty>No results.</CommandEmpty>
              <CommandGroup heading="Actions">
                <CommandItem>
                  Run build <CommandShortcut>⌘B</CommandShortcut>
                </CommandItem>
                <CommandItem>Open terminal</CommandItem>
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup heading="Other">
                <CommandItem>Settings</CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </Section>

        <Section title="Layout & display">
          <Card className="w-72">
            <CardHeader>
              <CardTitle>Card</CardTitle>
              <CardDescription>Card description</CardDescription>
              <CardAction>
                <Badge>New</Badge>
              </CardAction>
            </CardHeader>
            <CardContent>Card content</CardContent>
            <CardFooter>Card footer</CardFooter>
          </Card>
          <Accordion className="w-72">
            <AccordionItem value="a">
              <AccordionTrigger>Accordion A</AccordionTrigger>
              <AccordionContent>Content A</AccordionContent>
            </AccordionItem>
            <AccordionItem value="b">
              <AccordionTrigger>Accordion B</AccordionTrigger>
              <AccordionContent>Content B</AccordionContent>
            </AccordionItem>
          </Accordion>
          <Collapsible className="w-72">
            <CollapsibleTrigger render={<Button variant="outline" />}>
              Collapsible
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-2 text-sm">Collapsible content.</CollapsibleContent>
          </Collapsible>
          <Tabs defaultValue="one" className="w-72">
            <TabsList>
              <TabsTrigger value="one">One</TabsTrigger>
              <TabsTrigger value="two">Two</TabsTrigger>
            </TabsList>
            <TabsContent value="one">Tab one</TabsContent>
            <TabsContent value="two">Tab two</TabsContent>
          </Tabs>
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="#home">Home</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Components</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious href="#prev" />
              </PaginationItem>
              <PaginationItem>
                <PaginationLink href="#1" isActive>
                  1
                </PaginationLink>
              </PaginationItem>
              <PaginationItem>
                <PaginationEllipsis />
              </PaginationItem>
              <PaginationItem>
                <PaginationNext href="#next" />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
          <AvatarGroup>
            <Avatar>
              <AvatarFallback>PM</AvatarFallback>
            </Avatar>
            <Avatar>
              <AvatarFallback>PE</AvatarFallback>
            </Avatar>
            <AvatarGroupCount>+3</AvatarGroupCount>
          </AvatarGroup>
          <div className="w-48">
            <AspectRatio
              ratio={16 / 9}
              className="flex items-center justify-center rounded-md bg-muted text-sm"
            >
              Aspect ratio 16:9
            </AspectRatio>
          </div>
          <Carousel className="w-64">
            <CarouselContent>
              {['One', 'Two', 'Three'].map((item) => (
                <CarouselItem key={item}>
                  <div className="flex h-24 items-center justify-center rounded-md bg-muted">
                    Carousel {item}
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious />
            <CarouselNext />
          </Carousel>
          <ResizablePanelGroup
            orientation="horizontal"
            className="h-24 w-80 rounded-md border border-border"
          >
            <ResizablePanel>Resizable A</ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel>Resizable B</ResizablePanel>
          </ResizablePanelGroup>
          <ScrollArea className="h-24 w-56 rounded-md border border-border p-3">
            {[
              'alpha',
              'bravo',
              'charlie',
              'delta',
              'echo',
              'foxtrot',
              'golf',
              'hotel',
              'india',
              'juliett',
              'kilo',
              'lima',
            ].map((name, i) => (
              <p key={name} className="text-sm">
                Scroll row {i + 1}
              </p>
            ))}
          </ScrollArea>
          <Separator className="w-full" />
          <Empty className="w-72">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Spinner />
              </EmptyMedia>
              <EmptyTitle>Empty state</EmptyTitle>
              <EmptyDescription>Nothing here yet.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm">Create</Button>
            </EmptyContent>
          </Empty>
          <DirectionProvider direction="rtl">
            <div className="rounded-md border border-border p-3 text-sm">Direction: RTL</div>
          </DirectionProvider>
        </Section>

        <Section title="Data">
          <Table className="w-96">
            <TableCaption>Stack table</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Layer</TableHead>
                <TableHead>Choice</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>Client</TableCell>
                <TableCell>Rsbuild + React</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Database</TableCell>
                <TableCell>PostgreSQL + Drizzle</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <Calendar
            mode="single"
            selected={date}
            onSelect={setDate}
            className="rounded-md border border-border"
          />
          <ChartContainer config={chartConfig} className="h-56 w-80">
            <BarChart data={chartData}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="commits" fill="var(--color-commits)" radius={4} />
            </BarChart>
          </ChartContainer>
          <ItemGroup className="w-80">
            <Item>
              <ItemMedia variant="icon">
                <Spinner />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>Item title</ItemTitle>
                <ItemDescription>Item description</ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button size="sm" variant="outline">
                  Open
                </Button>
              </ItemActions>
            </Item>
            <ItemSeparator />
            <Item>
              <ItemContent>
                <ItemTitle>Second item</ItemTitle>
              </ItemContent>
            </Item>
          </ItemGroup>
          <Attachment className="w-72">
            <AttachmentMedia variant="icon">
              <Spinner />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>attachment.txt</AttachmentTitle>
              <AttachmentDescription>2 KB · text</AttachmentDescription>
            </AttachmentContent>
          </Attachment>
          <CodeBlock className="w-96">
            <CodeBlockHeader>
              <CodeBlockTitle>example.ts</CodeBlockTitle>
              <CodeBlockActions>
                <CodeBlockCopyButton value="const live = true;" />
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent>
              <CodeBlockLine>{'const live = true;'}</CodeBlockLine>
            </CodeBlockContent>
          </CodeBlock>
          <Marker>
            <MarkerIcon>
              <Spinner />
            </MarkerIcon>
            <MarkerContent>Marker content</MarkerContent>
          </Marker>
          <Trace className="w-80">
            <TraceLine>
              <TraceIcon>
                <Spinner />
              </TraceIcon>
              <div>
                <TraceTitle>Trace step</TraceTitle>
                <TraceDescription>Trace description</TraceDescription>
              </div>
            </TraceLine>
            <TraceCollapsible>
              <TraceCollapsibleTrigger>Details</TraceCollapsibleTrigger>
              <TraceCollapsibleContent>Trace details.</TraceCollapsibleContent>
            </TraceCollapsible>
          </Trace>
        </Section>

        <Section title="Chat & sidebar">
          <MessageGroup className="w-80">
            <Message>
              <MessageAvatar>
                <Avatar>
                  <AvatarFallback>PM</AvatarFallback>
                </Avatar>
              </MessageAvatar>
              <MessageContent>
                <MessageHeader>Patrik</MessageHeader>
                <Bubble>
                  <BubbleContent>Message bubble</BubbleContent>
                </Bubble>
                <MessageFooter>now</MessageFooter>
              </MessageContent>
            </Message>
          </MessageGroup>
          <BubbleGroup className="w-64">
            <Bubble>
              <BubbleContent>Bubble one</BubbleContent>
            </Bubble>
            <Bubble variant="outline">
              <BubbleContent>Bubble two</BubbleContent>
            </Bubble>
          </BubbleGroup>
          <MessageScrollerProvider>
            <MessageScroller className="h-40 w-80 rounded-md border border-border">
              <MessageScrollerViewport>
                <MessageScrollerContent className="p-3">
                  {['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'].map(
                    (name, i) => (
                      <MessageScrollerItem key={name} messageId={`m-${name}`}>
                        <p className="text-sm">Scroller message {i + 1}</p>
                      </MessageScrollerItem>
                    ),
                  )}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </MessageScrollerProvider>
          <div className="relative h-64 w-full overflow-hidden rounded-md border border-border">
            <SidebarProvider className="min-h-0">
              <Sidebar collapsible="none" className="h-64">
                <SidebarHeader>Sidebar</SidebarHeader>
                <SidebarContent>
                  <SidebarGroup>
                    <SidebarGroupLabel>Group</SidebarGroupLabel>
                    <SidebarGroupContent>
                      <SidebarMenu>
                        <SidebarMenuItem>
                          <SidebarMenuButton>Menu item</SidebarMenuButton>
                        </SidebarMenuItem>
                        <SidebarMenuItem>
                          <SidebarMenuButton>Another</SidebarMenuButton>
                        </SidebarMenuItem>
                      </SidebarMenu>
                    </SidebarGroupContent>
                  </SidebarGroup>
                </SidebarContent>
                <SidebarFooter>Footer</SidebarFooter>
              </Sidebar>
              <SidebarInset className="p-3">
                <SidebarTrigger />
                <p className="text-sm">Sidebar inset content</p>
              </SidebarInset>
            </SidebarProvider>
          </div>
        </Section>
      </div>
    </div>
  );
}
