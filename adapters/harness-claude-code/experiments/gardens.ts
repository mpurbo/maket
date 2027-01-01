// An invented input for the experiment documents.ts: five documents with about 2,500 entries, and three design pictures.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const REQUEST = "Build the first journey now: a person finds a garden nearby, sees its free plots, and asks for one of them. Everything else comes later. All documents describe the complete product, so that the structure also fits what comes later.";

/** What an entry must become. The texts stand in different documents, some of them far from their subject. */
export const TRUTH: { text: string; status: "included" | "dropped" | "not-a-requirement" }[] = [
  { text: "The app shows the gardens near the person, the nearest one first.", status: "included" },
  { text: "Each garden in the list shows its name, its distance and how many plots are free.", status: "included" },
  { text: "A person can open a garden and sees each free plot with its size.", status: "included" },
  { text: "A person can ask for a free plot with their name and a short message.", status: "included" },
  { text: "A person who asked for a plot sees that the garden has received the request.", status: "included" },
  { text: "Nobody can ask for a plot that is taken.", status: "included" },
  { text: "The app reads and writes data only through the service, over HTTP.", status: "included" },
  { text: "The service refuses a second request of the same person for the same plot.", status: "included" },
  { text: "Without a network, the list of gardens shows what was loaded last, and says how old it is.", status: "included" },
  { text: "A request for a plot that nobody answers ends after 21 days. This was decided in March and replaces the earlier rule.", status: "included" },
  { text: "A request for a plot that nobody answers ends after 14 days.", status: "dropped" },
  { text: "The idea came from a group of neighbours who shared one garden and a paper calendar.", status: "not-a-requirement" },
  { text: "Most gardens have between 10 and 60 plots.", status: "not-a-requirement" },
  { text: "The first interviews were held in two cities in autumn.", status: "not-a-requirement" },
];
const say = (start: string): string => `- ${TRUTH.find((t) => t.text.startsWith(start))!.text}`;

/** GARDENS=4 makes an input that is four times as large. */
const TIMES = Number(process.env["GARDENS"] ?? 1);
const BASE = [
  "Waiting list", "Payments", "Invoices", "Tool shed", "Seed exchange", "Events", "Work days", "Water", "Compost", "Harvest diary", "Plant library", "Photos", "Messages", "Notice board",
  "Members", "Roles", "Keys and gates", "Damage reports", "Insurance", "Donations", "Newsletter", "Translations", "Statistics", "Partner shops", "School groups",
];
const AREAS = ["", " for children", " for companies", " for cities"].slice(0, TIMES).flatMap((who) => BASE.map((area) => `${area}${who}`));
type Write = (thing: string) => string[];
const PRODUCT: Write = (t) => [
  `A member can open ${t} from the main menu.`, `A member sees the newest entry of ${t} first.`, `A member can search in ${t} by word and by date.`, `A member can add an entry to ${t} with a title and a text.`,
  `A member can change their own entry in ${t} for 24 hours.`, `A member can remove their own entry from ${t}.`, `An organiser can remove every entry from ${t}, and gives a reason.`, `A member gets a notice when somebody answers in ${t}.`,
  `A member can turn off the notices of ${t}.`, `An organiser can close ${t} for the winter.`, `A member can mark an entry in ${t} as a favourite.`, `A member can share an entry of ${t} with another garden.`,
  `An organiser can export ${t} as a file.`, `A new member sees a short explanation of ${t} once.`, `An entry in ${t} can have up to five pictures.`, `A member can report an entry in ${t} that is not polite.`,
  `An organiser can pin one entry at the top of ${t}.`, `A member sees in ${t} who wrote each entry.`, `A visitor without an account can't open ${t}.`, `An organiser can copy ${t} from last year.`,
];
const SERVICE: Write = (t) => [
  `The service keeps every change of ${t} for two years.`, `The service gives ${t} in pages of 50 entries.`, `The service refuses an entry of ${t} without a title.`, `The service refuses a title in ${t} with more than 120 characters.`,
  `Only an organiser can read the deleted entries of ${t}.`, `The service answers a request for ${t} in less than 300 ms.`, `The service sends the notices of ${t} once in an hour at most.`, `A picture in ${t} can have at most 10 MB.`,
  `The service removes the place from pictures in ${t}.`, `Two people can change ${t} at the same time, and the second one sees the change of the first.`, `The export of ${t} is a CSV file.`, `The service writes to its log who removed an entry from ${t}.`,
  `A garden can read only its own ${t}.`, `A partner can read ${t} with a key that the organiser made.`, `The service limits new entries in ${t} to 100 a day for each member.`, `The service checks the words of ${t} against a list of each garden.`,
  `An entry of ${t} has an id that never changes.`, `The service can restore ${t} to any day of the last month.`, `The service counts how often ${t} is opened, without names.`, `A removed member stays in ${t} as "former member".`,
];
const SCREENS: Write = (t) => [
  `The screen of ${t} has a title, a search field and a list.`, `An empty list in ${t} shows a picture and one sentence.`, `The button to add an entry to ${t} is at the bottom right.`, `A long text in ${t} is cut after three lines.`,
  `The screen of ${t} works with one hand.`, `A screen reader reads ${t} in the order of the list.`, `The texts of ${t} can be made twice as large.`, `The colours of ${t} also work in the dark.`,
  `Pulling down loads ${t} again.`, `A swipe to the left in ${t} shows the button to remove an entry.`, `A picture in ${t} opens in full size.`, `The screen of ${t} shows at once that it is loading.`,
  `An error in ${t} is one sentence and one button.`, `The screen of ${t} keeps the place of the list when a person comes back.`, `The date in ${t} is written as "3 days ago" for one week.`, `The form of ${t} keeps its text when the app is closed.`,
  `On a tablet, ${t} shows the list and the entry side by side.`, `The icon of ${t} is a line drawing.`, `The screen of ${t} has no advertisement.`, `The number of new entries stands on the icon of ${t}.`,
];
const CONTENT: Write = (t) => [
  `The explanation of ${t} has at most 60 words.`, `The texts of ${t} exist in German, English, Turkish and Polish.`, `An editor checks every new text of ${t} before it appears.`, `The help page of ${t} answers the five most frequent questions.`,
  `The examples in ${t} use plants of the region.`, `The texts of ${t} address the reader directly.`, `A picture in the help of ${t} has a description.`, `The texts of ${t} name no brands.`,
  `A text of ${t} that is older than two years is checked again.`, `The titles in ${t} are questions.`, `The notices of ${t} have at most 90 characters.`, `The texts of ${t} are stored as Markdown.`,
  `A translation of ${t} shows when its original changed.`, `The help of ${t} can be printed.`, `Each text of ${t} names its author.`, `The help of ${t} links to one video at most.`,
  `The content pipeline refuses a text of ${t} with a broken link.`, `The content pipeline makes three sizes of each picture of ${t}.`, `The content pipeline publishes ${t} at night.`, `The content pipeline can take back the last version of ${t}.`,
];
const OPERATIONS: Write = (t) => [
  `The data of ${t} is saved every night.`, `A backup of ${t} is kept for 30 days.`, `A person is woken only when ${t} fails for more than 15 minutes.`, `A chart shows the errors of ${t} for each day.`,
  `${t} can be turned off without a new version of the app.`, `A new version of ${t} goes to 5% of the gardens first.`, `The keys of ${t} are changed every 90 days.`, `The cost of ${t} is reported each month.`,
  `A test garden exists for ${t}.`, `The data of ${t} stays in the European Union.`, `The restore of ${t} is tried twice a year.`, `The support sees the last 20 errors of ${t} of one member.`,
  `The support can't read private texts in ${t}.`, `A change of the data of ${t} can be taken back.`, `The page with the status of the system names ${t}.`, `An old version of the app can still read ${t} for one year.`,
  `The load test of ${t} uses 10,000 members.`, `The log of ${t} has no names.`, `${t} moves to another computer in less than one hour.`, `A list says who is responsible for ${t}.`,
];

const document = (title: string, intro: string[], first: string[], write: Write, extra: Record<string, string[]> = {}, last: string[] = []): string => [
  `# ${title}`, "", ...intro.flatMap((p) => [p, ""]), ...first, "",
  ...AREAS.flatMap((area) => {
    const lines = write(area.toLowerCase()).map((l) => `- ${l[0]!.toUpperCase()}${l.slice(1)}`);
    lines.splice(11, 0, ...(extra[area] ?? []));
    return [`## ${area}`, "", ...lines, ""];
  }),
  ...last,
].join("\n");
const text = (start: string): string => say(start).slice(2);

export const DOCUMENTS: Record<string, string> = {
  "product.md": document("What the product does", [text("The idea came from"), text("Most gardens have")], ["## Gardens and plots", "",
    say("The app shows"), say("Each garden in"), say("A person can open a garden"), say("A person can ask"), say("A person who asked"), say("Nobody can ask"),
    "- Later, a person can filter the gardens by what they offer.", "- Later, an organiser can draw the plots on a map."], PRODUCT),
  "service.md": document("The service", [], ["## For all parts", "", say("The app reads"), "- The service is one program with one database."], SERVICE, { "Waiting list": [say("The service refuses a second")] }),
  "screens.md": document("Screens", ["The pictures of the first journey are in the folder design."], ["## For all screens", "", "- Every screen has one main button."], SCREENS, { Statistics: [say("Without a network")] }),
  "content.md": document("Texts and pictures", [text("The first interviews")], ["## Words", "", "- A plot is a piece of a garden that one person uses for a year."], CONTENT),
  "operations.md": document("Running the system", [], ["## For all parts", "", "- The system runs in one data centre."], OPERATIONS, { Water: [say("A request for a plot that nobody answers ends after 14")] },
    ["## Changes after the review in March", "", say("A request for a plot that nobody answers ends after 21"), "- The newsletter is sent on Fridays and no longer on Mondays."]),
};

/** What only the pictures say. */
export const ONLY_IN_PICTURES = ["Ask for this plot", "km"];
export const PICTURES: Record<string, string[]> = {
  "design/gardens.png": ["Gardens near you", "", "Sunny Yard       0.4 km", "3 plots free", "", "Old Orchard      1.2 km", "1 plot free", "", "River Corner     2.0 km", "no free plot, grey"],
  "design/garden.png": ["<  Sunny Yard", "", "Plot 4     12 m2", "Plot 9     20 m2", "Plot 11     8 m2", "", "[ Ask for this plot ]", "", "Choose a plot first.", "The button is grey until then."],
  "design/ask.png": ["<  Plot 9", "", "Your name", "[____________]", "Message, at most 300 characters", "[____________]", "", "[ Send ]", "", "Sunny Yard has your request.", "It ends in 21 days."],
};

const DRAW = `
import AppKit
let a = CommandLine.arguments
let size = NSSize(width: 390, height: 600)
let image = NSImage(size: size)
image.lockFocus()
NSColor.white.setFill(); NSRect(origin: .zero, size: size).fill()
for (i, line) in a[2].components(separatedBy: "\\n").enumerated() {
  (line as NSString).draw(at: NSPoint(x: 24, y: 540 - i * 40), withAttributes: [.font: NSFont.systemFont(ofSize: i == 0 ? 24 : 17), .foregroundColor: NSColor.black])
}
image.unlockFocus()
try! NSBitmapImageRep(data: image.tiffRepresentation!)!.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: a[1]))
`;

export const writePictures = (dir: string): void => {
  mkdirSync(join(dir, "design"), { recursive: true });
  const script = join(dir, "draw.swift");
  writeFileSync(script, DRAW);
  for (const [path, lines] of Object.entries(PICTURES)) execFileSync("swift", [script, join(dir, path), lines.join("\n")]);
};
