import { isTextLine, parseDefinition, parseText } from './format.js';
import { ROOT_KIND, type GraphData } from './types.js';

/** The kind of graph an AI prompt asks for: a free-form node graph, a flowchart, a mind map or a UML diagram. */
export type AIGraphType = 'graph' | 'flowchart' | 'mindmap' | 'class' | 'usecase' | 'state' | 'activity' | 'sequence';

const SYNTAX = `Describe the graph using ONLY the following line-based text format, with no explanation.
One statement per line:
  A -> B             directed link from A to B
  A - B              undirected link
  A -> B | Yes       link with a label (label goes after "|")
  A -> B -> C        chains are allowed
  A: Display title   give node A a title (ids should be short, without spaces)
  A :: kind          set node A's kind (the rest of the line)
  A = {"key": 1}     attach JSON data to node A (single line)
  A ~ Longer text    note shown beside node A (always its own line; \\n breaks the line)
Every node must be connected to something.
Notes are optional. Keep titles short and put a detail or explanation in a note where it helps, instead of adding a node for it.`;

const TYPES: Record<AIGraphType, { name: string; rules: string; example: string }> = {
  graph: {
    name: 'Node graph',
    rules: `Use directed (->) or undirected (-) links as fits the description.
Kinds are optional, free-form tags (e.g. "A :: enemy npc"); only "${ROOT_KIND}" means something: it marks the root a tree layout starts from.
Weights are allowed: "A -> B [5]" weights a link, a line "A [3]" weights a node.`,
    example: `  Town - Forest [4]
  Town - Mine [7]
  Forest - Cave [2]
  Mine - Cave [3]
  Town :: settlement
  Cave = {"loot": "gold"}
  Mine ~ Closed at night, so travel by day`,
  },
  flowchart: {
    name: 'Flowchart',
    rules: `Use directed links (->).
Kinds: "start" (exactly one), "end" (at least one), "decision" (a question; its outgoing links need labels such as Yes/No), "io" (input or output). Leave the kind out for ordinary steps (drawn as process boxes).
No weights.`,
    example: `  Start :: start
  Check: Is it valid?
  Check :: decision
  Start -> Check
  Check -> Save | Yes
  Check -> Ask | No
  Ask: Ask again
  Ask :: io
  Ask -> Check
  Ask ~ Say which field was wrong
  Save :: end`,
  },
  mindmap: {
    name: 'Mind map',
    rules: `Exactly one node has kind "${ROOT_KIND}": the central topic. Every other node is connected as a tree outward from it with undirected links (-), one parent per node.
No other kinds and no weights.`,
    example: `  Trip :: ${ROOT_KIND}
  Trip - Flights
  Trip - Packing
  Flights - Book outbound
  Flights - Book return
  Packing - Passport
  Passport ~ Must be valid for six months after the trip`,
  },
  class: {
    name: 'Class diagram',
    rules: `Each node is a class; use its name as the id.
Kinds: "interface", "abstract" (abstract class), "enum", "package" (holds classes). Leave the kind out for an ordinary class; any other kind is shown as a stereotype.
List attributes, operations and enum values one per line, starting with the class. Operations have parentheses; + - # are public, private and protected:
  A | +name: string
  A | +save(): void
Give each relationship its kind after the link:
  A -> B :: inheritance     A is a subclass of B
  A -> B :: realization     A implements the interface B
  A - B :: composition      B is a part of A and doesn't exist without it
  A - B :: aggregation      B belongs to A but can exist without it
  A -> B :: dependency      A uses B
  A -> B                    A refers to B (association; "A - B" when both know each other)
Multiplicities come after the kind in quotes, the left node's first, and the label goes last:
  A - B :: composition "1" "0..*" | contains
  A -> B :: "0..*" "1"
Put classes in a package, which needs no links of its own:
  Shop { Order, Customer }
No weights.`,
    example: `  Customer | -name: string
  Customer | +order(cart: Cart): Order
  Order | -total: Money
  Order | +pay(method: Payment): void
  OrderLine | -quantity: int
  Payment :: interface
  Payment | +charge(amount: Money): boolean
  CardPayment | -cardToken: string
  Customer -> Order :: "1" "0..*" | places
  Order - OrderLine :: composition "1" "1..*"
  Order -> Payment :: dependency
  CardPayment -> Payment :: realization
  Payment ~ New payment methods only need to implement this`,
  },
  usecase: {
    name: 'Use case diagram',
    rules: `Kinds: "actor" (a person or another system that takes part), "system" (the boundary around the use cases). Leave the kind out for use cases and title them with a verb, such as "Place order".
Put the use cases inside the system, which needs no links of its own, and leave the actors outside it:
  Shop { Browse, Buy }
Link each actor to the use cases it takes part in without arrows. Write the actor first ("User - Buy"), but last if it only helps out, such as a payment provider ("Buy - Bank").
Links between use cases have a kind:
  A -> B :: include         doing A always does B as well
  A -> B :: extend          A is an optional addition to B
  A -> B :: inheritance     A is a special case of B (also between two actors)
No weights.`,
    example: `  Reader :: actor
  Librarian :: actor
  Mail: Mail server
  Mail :: actor
  Library :: system
  Library { Search, Borrow, Check, Reserve, Remind }
  Search: Search the catalogue
  Borrow: Borrow a book
  Check: Check the library card
  Reserve: Reserve a book
  Remind: Send reminders
  Reader - Search
  Reader - Borrow
  Librarian - Remind
  Remind - Mail
  Borrow -> Check :: include
  Reserve -> Borrow :: extend
  Reserve ~ Only when every copy is out`,
  },
  state: {
    name: 'State diagram',
    rules: `Each node is a state and each link (->) a transition. Label transitions with their event, and if needed a guard and an action: "A -> B | submit [valid] / save". A state may link to itself.
Kinds: "start" (exactly one, outside any composite state), "end", "choice" (its outgoing links are labelled with guards), "fork" and "join" (parallel states begin and end), "history", "composite" (a state that holds others). Leave the kind out for ordinary states.
List what a state does, one per line, starting with the state:
  A | entry / start timer
  A | do / show progress
Put states inside a composite state; it can have a start and an end of its own:
  A { AStart, B, C }
No weights.`,
    example: `  Start :: start
  Start -> Idle
  Idle -> Active | insert coin
  Active :: composite
  Active { Choosing, Dispensing }
  Choosing | entry / show menu
  Choosing -> Choosing | key pressed
  Choosing -> Dispensing | confirm [in stock]
  Dispensing | do / run motor
  Active -> Idle | done / return change
  Active -> Off | power cut
  Off :: end
  Active ~ A power cut ends it, whatever it is doing`,
  },
  activity: {
    name: 'Activity diagram',
    rules: `Each node is an action and the links (->) show what comes next.
Kinds: "start" (exactly one), "end" (at least one), "decision" (a question; its outgoing links need labels such as Yes/No), "merge" (branches come back together), "fork" (splits into parallel branches), "join" (waits for all of them), "flowend" (ends one branch only), "object" (data that is passed on), "lane" (a column for whoever does the actions). Leave the kind out for actions.
Use lanes when several people or systems take part. Then put every node in one; lanes need no links of their own:
  Customer :: lane
  Customer { Start, Order }
No weights.`,
    example: `  Customer :: lane
  Shop :: lane
  Customer { Start, Order, Receive, Done }
  Shop { Check, Pack, Refund }
  Start :: start
  Start -> Order
  Order: Place order
  Order -> Check
  Check: In stock?
  Check :: decision
  Check -> Pack | Yes
  Check -> Refund | No
  Pack: Pack and ship
  Pack -> Receive
  Receive: Receive parcel
  Receive -> Done
  Refund -> Done
  Done :: end
  Refund ~ Within three days`,
  },
  sequence: {
    name: 'Sequence diagram',
    rules: `Each node is a participant and each link (->) a message with its text as the label. The order of the lines is the order of the messages, so write every message on a line of its own, without chains.
First list the participants from left to right, one per line. Kind "actor" marks a person; leave the kind out for the others.
Kinds of messages: leave it out for a call that waits for an answer, "reply" for the answer to a call, "async" for a message nobody waits for. Let every call that returns something have its reply:
  A -> B | getPrice(item)
  B -> A :: reply | price
A participant may send a message to itself: "A -> A | check stock".
Put messages inside a fragment with a block. Its kind is "loop", "opt" (only if), "alt" (either or) or "par" (at the same time), and its title is the condition. A block of kind "else" inside an alt or par block starts the next branch:
  Paid :: alt
  Paid: card accepted
  Failed :: else
  Failed: card refused
  Paid {
    A -> B | ship
    Failed {
      A -> B | cancel
    }
  }
No weights.`,
    example: `  User :: actor
  Shop: Web shop
  Bank
  User -> Shop | checkout(cart)
  Shop -> Shop | reserve items
  Retry :: loop
  Retry: until paid, at most 3 times
  Retry {
    Shop -> Bank | charge(card, total)
    Bank -> Shop :: reply | result
  }
  Shop -> User :: reply | order number
  Shop -> User :: async | confirmation e-mail
  Bank ~ Answers within a second`,
  },
};

/**
 * Prompt for an AI system prompt so it answers in the text format `loadFromAIText` understands.
 * With a graph type it describes only that type's kinds, rules and example; without one, every type's.
 */
export function graphFormatPrompt(type?: AIGraphType): string {
  if (type) {
    const t = TYPES[type];
    return `${SYNTAX}\n\nCreate a ${t.name.toLowerCase()}.\n${t.rules}\nExample:\n${t.example}`;
  }
  const sections = Object.values(TYPES).map(t => `${t.name}:\n${t.rules}\nExample:\n${t.example}`);
  return `${SYNTAX}\n\nFollow the rules for the kind of graph asked for.\n\n${sections.join('\n\n')}`;
}

/** `graphFormatPrompt()`: the format plus the kinds, rules and an example for every graph type. */
export const GRAPH_FORMAT_PROMPT = /* @__PURE__ */ graphFormatPrompt();

export interface AIGraphResult {
  data: GraphData;
  /** Problems found; send these back to the AI to let it fix its output. */
  warnings: string[];
}

/** Strips things models tend to add around the format: code fences, bullets, prose arrows (except in the text of notes and members). */
export function cleanAIText(text: string): string {
  return text
    .split('\n')
    .filter(l => !/^\s*```/.test(l))
    .map(l => {
      const line = l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '');
      const links = line
        .replace(/\s*(?:-{2,}>|={1,2}>|→)\s*/g, ' -> ')
        .replace(/\s*(?:<-{2,}|←)\s*/g, ' <- ');
      return isTextLine(links) ? line : links;
    })
    .join('\n');
}

/** Cleans and parses AI output (text format or JSON) without ever throwing. */
export function loadFromAIText(text: string): AIGraphResult {
  const warnings: string[] = [];
  const cleaned = cleanAIText(text).trim();
  if (cleaned.startsWith('{')) {
    try {
      return { data: parseDefinition(cleaned), warnings };
    } catch (e) {
      const message = (e as Error).message;
      warnings.push(e instanceof SyntaxError ? `Invalid JSON: ${message}` : message);
    }
    return { data: { nodes: [], links: [] }, warnings };
  }
  const data = parseText(cleaned, warnings);
  if (!data.nodes.length) warnings.push('No nodes found');
  return { data, warnings };
}
