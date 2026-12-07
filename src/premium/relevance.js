/**
 * Strict keyword relevance for the live supplier search.
 *
 * A supplier keyword page is not a clean result list: the same page carries
 * sponsored rows, “you may also like” rows and whatever the shop sells beside
 * the keyword. Reading it as-is is why “spykar jeans” came back with socks,
 * pipes and cups. Every row is matched against the seller's own words before it
 * reaches the grid:
 *
 *  - a query is split into concept groups, and each group is widened with the
 *    words a listing uses for the same thing (jeans → denim, trousers, pants…);
 *  - a row that covers every group is an exact match and comes first;
 *  - a row that covers the query's own product word (“jeans”) is kept after it;
 *  - a row that covers neither is dropped, so the page shows fewer, relevant
 *    products instead of filling itself with unrelated ones.
 *
 * Nothing here invents a product: it only decides which of the rows the
 * suppliers published belong to what was asked for.
 */
/** Words that say how to search rather than what to look for. */
const STOPWORDS = new Set([
    'a', 'an', 'and', 'the', 'for', 'with', 'without', 'of', 'in', 'on', 'at', 'to', 'by', 'from',
    'best', 'cheap', 'cheapest', 'wholesale', 'bulk', 'buy', 'top', 'new', 'hot', 'sale', 'free',
    'shipping', 'dropship', 'dropshipping', 'supplier', 'suppliers', 'factory', 'price', 'online',
    'high', 'quality', 'premium', 'custom', 'customized', 'pcs', 'piece', 'pieces', 'set', 'sets',
]);
/**
 * The words a listing uses for the same product idea. Keyed by the singular
 * stem, so “jeans”, “jean” and “Jeans!” all reach the same group.
 */
const RELATED = {
    jean: ['denim', 'trouser', 'pant', 'skinny', 'slim', 'straight', 'bootcut', 'baggy', 'jegging', 'chino', 'cargo', 'flare', 'stretch'],
    denim: ['jean', 'trouser', 'jacket', 'shirt', 'skirt'],
    trouser: ['pant', 'jean', 'chino', 'cargo', 'legging'],
    pant: ['trouser', 'jean', 'chino', 'cargo', 'short', 'legging'],
    short: ['short', 'bermuda', 'trouser', 'pant'],
    shirt: ['tshirt', 'tee', 'top', 'blouse', 'tunic', 'polo'],
    tshirt: ['tee', 'shirt', 'top', 'polo'],
    dress: ['gown', 'frock', 'maxi', 'midi', 'sundress'],
    hoodie: ['sweatshirt', 'sweater', 'pullover', 'jumper', 'jacket'],
    jacket: ['coat', 'hoodie', 'bomber', 'parka', 'windbreaker'],
    shoe: ['sneaker', 'sandal', 'slipper', 'boot', 'loafer', 'footwear', 'heel', 'trainer'],
    sneaker: ['shoe', 'trainer', 'footwear', 'running'],
    bag: ['handbag', 'purse', 'tote', 'backpack', 'pouch', 'clutch', 'satchel', 'luggage'],
    backpack: ['bag', 'rucksack', 'daypack', 'schoolbag'],
    wallet: ['purse', 'cardholder', 'pouch'],
    watch: ['smartwatch', 'wristwatch', 'timepiece', 'band'],
    earbud: ['earphone', 'headphone', 'headset', 'airpod', 'tws', 'bud', 'in-ear'],
    headphone: ['earphone', 'earbud', 'headset', 'audio'],
    speaker: ['soundbox', 'audio', 'boombox'],
    phone: ['iphone', 'smartphone', 'mobile', 'cellphone', 'android'],
    case: ['cover', 'shell', 'bumper', 'pouch', 'housing', 'protector', 'sleeve', 'skin'],
    charger: ['adapter', 'charging', 'cable', 'power', 'pd', 'usbc'],
    cable: ['wire', 'cord', 'charger', 'usb'],
    keyboard: ['keypad', 'mechanical', 'typewriter'],
    mouse: ['mice', 'trackpad', 'pointer'],
    lamp: ['light', 'lighting', 'lantern', 'sconce', 'bulb'],
    light: ['lamp', 'lighting', 'led', 'strip', 'bulb'],
    mug: ['cup', 'tumbler', 'flask', 'thermos', 'teacup'],
    cup: ['mug', 'tumbler', 'glass', 'bottle'],
    bottle: ['flask', 'tumbler', 'thermos', 'canteen', 'hydrate'],
    sock: ['sock', 'hosiery', 'stocking', 'ankle', 'crew'],
    hat: ['cap', 'beanie', 'bucket', 'sunhat', 'visor'],
    cap: ['hat', 'beanie', 'snapback', 'baseball'],
    sunglass: ['glasses', 'shade', 'eyewear', 'goggle'],
    glass: ['sunglass', 'eyewear', 'spectacle', 'drinkware'],
    ring: ['jewelry', 'jewellery', 'band', 'gemstone'],
    necklace: ['jewelry', 'jewellery', 'chain', 'pendant', 'choker'],
    toy: ['toys', 'figure', 'playset', 'puzzle', 'doll'],
    puzzle: ['toy', 'jigsaw', 'brainteaser'],
    pet: ['dog', 'cat', 'puppy', 'kitten', 'animal'],
    dog: ['pet', 'puppy', 'canine'],
    cat: ['pet', 'kitten', 'feline'],
    yoga: ['fitness', 'gym', 'workout', 'mat', 'pilates'],
    fitness: ['gym', 'workout', 'yoga', 'exercise', 'training'],
    kitchen: ['cookware', 'utensil', 'gadget', 'cooking', 'bakeware'],
    blender: ['juicer', 'mixer', 'smoothie', 'grinder'],
    vacuum: ['cleaner', 'cleaning', 'sweeper', 'hoover'],
    curtain: ['drape', 'blind', 'window', 'valance'],
    pillow: ['cushion', 'pillowcase', 'throw'],
    blanket: ['throw', 'quilt', 'duvet', 'comforter'],
    storage: ['organizer', 'organiser', 'box', 'container', 'rack', 'shelf'],
    tool: ['tools', 'wrench', 'screwdriver', 'plier', 'hardware'],
    drill: ['tool', 'driver', 'screwdriver', 'bit'],
    pipe: ['tube', 'tubing', 'hose', 'fitting', 'plumbing', 'connector'],
    hose: ['pipe', 'tube', 'tubing', 'irrigation'],
    car: ['auto', 'automotive', 'vehicle', 'truck', 'motor'],
    bike: ['bicycle', 'cycle', 'cycling', 'scooter'],
    makeup: ['cosmetic', 'beauty', 'lipstick', 'foundation', 'eyeshadow'],
    skincare: ['skin', 'serum', 'cream', 'lotion', 'moisturizer', 'beauty'],
    hair: ['hairdryer', 'straightener', 'curler', 'wig', 'extension'],
    baby: ['infant', 'newborn', 'toddler', 'kids', 'child'],
    kid: ['child', 'baby', 'toddler', 'boy', 'girl'],
    school: ['stationery', 'student', 'pencil', 'notebook', 'office'],
    office: ['stationery', 'desk', 'school', 'workspace'],
    garden: ['outdoor', 'plant', 'patio', 'planter', 'yard'],
    plant: ['garden', 'planter', 'pot', 'succulent', 'seed'],
    christmas: ['holiday', 'festive', 'xmas', 'decor'],
    halloween: ['costume', 'cosplay', 'party', 'decor'],
    costume: ['cosplay', 'halloween', 'fancy', 'dress'],
    led: ['light', 'lamp', 'strip', 'neon'],
};
/** A word reduced to one spelling, so plurals and punctuation never split a match. */
function normalize(word) {
    return word.toLowerCase().replace(/[^a-z0-9]/g, '');
}
/** Light stemming: “jeans”, “boxes” and “watches” reach “jean”, “box”, “watch”. */
function stem(word) {
    if (word.length > 4 && /ies$/.test(word))
        return `${word.slice(0, -3)}y`;
    if (word.length > 4 && /(?:ses|ches|shes|xes|zes)$/.test(word))
        return word.slice(0, -2);
    if (word.length > 3 && /s$/.test(word) && !/(?:ss|us|is)$/.test(word))
        return word.slice(0, -1);
    return word;
}
/** One query word as a concept group: its own spelling plus its related words. */
function groupFor(word) {
    const plain = normalize(word);
    const key = stem(plain);
    const related = RELATED[key] ?? RELATED[plain] ?? [];
    const words = new Set([key]);
    for (const term of related) {
        const clean = stem(normalize(term));
        if (clean)
            words.add(clean);
    }
    return { words: [...words], product: Boolean(RELATED[key] ?? RELATED[plain]) };
}
/** The concept groups a keyword search is judged against, in the order typed. */
export function queryGroups(term) {
    const words = term.split(/[^A-Za-z0-9]+/).filter(Boolean);
    return words
        .filter(word => !STOPWORDS.has(word.toLowerCase()))
        /* A stray letter (“t” from “t-shirt”) cannot be a product word. */
        .filter(word => word.length > 1)
        /* A bare one- or two-digit number narrows a model name, it is not the product. */
        .filter(word => !/^\d{1,2}$/.test(word))
        .map(groupFor)
        .filter(group => group.words.length > 0);
}
/** The title's own words, normalized and stemmed, as one lookup set. */
function titleWords(title) {
    const words = title.split(/[^A-Za-z0-9]+/).filter(Boolean);
    return new Set(words.map(word => stem(normalize(word))).filter(Boolean));
}
/**
 * The rows of a page that belong to the keyword, best matches first.
 *
 * Exact matches (every group of the query) come first, then rows that carry the
 * query's product word, then nothing: an unrelated row is never rendered just to
 * fill the grid. A query with no usable words leaves the rows untouched.
 */
export function rankRows(rows, term) {
    const groups = queryGroups(term);
    if (groups.length === 0)
        return rows;
    /* “jeans” decides the subject even when the query ends with “for men”. */
    let head = groups[groups.length - 1];
    for (const group of groups)
        if (group.product)
            head = group;
    const exact = [];
    const related = [];
    for (const row of rows) {
        const words = titleWords(row.title ?? '');
        const covered = groups.reduce((total, group) => (group.words.some(word => words.has(word)) ? total + 1 : total), 0);
        if (covered === groups.length)
            exact.push(row);
        else if (head.words.some(word => words.has(word)))
            related.push(row);
    }
    return [...exact, ...related];
}
/** True when this one title belongs to the keyword. */
export function isRelevant(title, term) {
    return rankRows([{ title }], term).length > 0;
}
