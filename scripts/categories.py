"""LOCALKIT categories: 12 broad groups, each split into specific categories.

GROUPS keep the old category ids (pdf, image, ...) so /category/pdf/ links keep working.
CATS are the specific categories. Each tool lands in exactly one specific category:
RULES are tried in order (regex on the tool name, first match wins); a tool no rule
matches goes to its group's default (the first category listed for that group).

icon = Lucide glyph (ISC) that scripts/build-icons.mjs turns into a 3D-style SVG in icons/cat/.
"""

# (id, name, description, color)
GROUPS = [
    ("pdf", "PDF", "Merge, split, sign, protect and convert PDFs", "#ff5d5d"),
    ("image", "Image", "Edit, convert, compress and frame images", "#ffa63d"),
    ("data", "Data", "CSV, JSON, Excel and statistics", "#3ecf8e"),
    ("developer", "Developer", "Encoders, formatters, generators and references", "#4d7cff"),
    ("design", "Design", "Color, gradients, CSS generators, type and SVG", "#d36bff"),
    ("media", "Media", "Audio and video, recorded and edited locally", "#ff6fae"),
    ("security", "Security", "Passwords, hashes, keys, ciphers and privacy", "#22c7b8"),
    ("social", "Social", "Post images, captions and SEO previews", "#f5c84c"),
    ("text", "Text", "Count, clean, convert and compare text", "#8fa2ff"),
    ("business", "Business", "Invoices, margins and marketing math", "#c49a6c"),
    ("file", "File", "ZIP, archives and file inspection", "#8aa0b6"),
    ("money", "Money", "Loans, savings, investing and everyday bills", "#ff8a5c"),
    ("math", "Math & Science", "Algebra, geometry, statistics, physics and chemistry", "#38bdf8"),
    ("everyday", "Everyday", "Converters, dates, timers, QR codes and life helpers", "#7bd65f"),
]

# Lucide glyph for each group's 3D icon
GROUP_ICON = {"pdf": "file-text", "image": "image", "data": "database", "developer": "terminal", "design": "palette", "media": "clapperboard", "security": "shield-check", "social": "share-2", "text": "letter-text", "business": "briefcase", "file": "folder-open", "money": "coins", "math": "sigma", "everyday": "sun"}

# (id, name, description, group, Lucide glyph for the 3D icon, emoji)
CATS = [
    # PDF
    ("pdf-pages", "Organize PDF Pages", "Merge, split, extract, reorder and rotate pages", "pdf", "files", "📑"),
    ("pdf-edit", "Edit & Sign PDF", "Edit, annotate, sign, stamp and number PDFs", "pdf", "file-pen-line", "✍️"),
    ("pdf-convert", "Convert PDF", "Turn files into PDFs and PDFs into images, text or HTML", "pdf", "file-output", "🔄"),
    ("pdf-secure", "PDF Security", "Protect, unlock, redact and clean PDFs", "pdf", "file-lock-2", "🔒"),
    ("pdf-inspect", "View & Inspect PDF", "Read, present, compare and analyze PDFs", "pdf", "file-search", "🔍"),
    ("pdf-scan", "Scan & Compress", "Scan documents and IDs, shrink PDF size", "pdf", "scan-line", "📷"),
    # Image
    ("img-edit", "Photo Editing", "Crop, rotate, adjust light and color, fix photos", "image", "image", "🖼️"),
    ("img-effects", "Filters & Effects", "Artistic filters, retro looks and color effects", "image", "wand-sparkles", "✨"),
    ("img-convert", "Image Converters", "JPG, PNG, WebP, AVIF, Base64 and more", "image", "repeat", "🔁"),
    ("img-compress", "Compress & Resize", "Shrink, resize and batch-process images", "image", "shrink", "🗜️"),
    ("img-combine", "Combine & Split", "Stitch, split, collage, sprites and GIFs", "image", "layout-grid", "🧩"),
    ("img-frame", "Frames & Mockups", "Borders, rounded corners and device mockups", "image", "monitor-smartphone", "🖥️"),
    ("img-text", "Memes & Text on Images", "Memes, captions, watermarks and ASCII art", "image", "message-square-quote", "💬"),
    ("img-bg", "Backgrounds & Cutouts", "Remove backgrounds, make patterns and textures", "image", "eraser", "✂️"),
    ("img-icons", "Icons & Favicons", "Favicons, app icons, ICO files and thumbnails", "image", "app-window", "⭐"),
    ("img-inspect", "Inspect & Analyze Images", "Metadata, colors, histograms and comparisons", "image", "pipette", "🔬"),
    # Data
    ("csv", "CSV Tools", "Clean, analyze, sort and validate CSV files", "data", "sheet", "🧾"),
    ("json", "JSON Tools", "Format, validate, diff and query JSON", "data", "braces", "🧱"),
    ("excel", "Spreadsheets & Excel", "View and convert Excel files", "data", "table-2", "📊"),
    ("data-convert", "Data Converters", "CSV, JSON, YAML, XML and SQL conversions", "data", "arrow-left-right", "🔀"),
    ("mock-data", "Mock Data", "Fake CSV, JSON and test data", "data", "flask-conical", "🧪"),
    # Developer
    ("encode", "Encode & Decode", "Base64, URL, HTML, hex, binary and Unicode", "developer", "binary", "🔣"),
    ("code-format", "Formatters & Minifiers", "Beautify and minify SQL, HTML, CSS, XML and more", "developer", "paintbrush", "🧹"),
    ("code-convert", "Code Converters", "JSON to types, config formats, JSX and tables", "developer", "code-xml", "⚙️"),
    ("web-api", "HTTP, URLs & APIs", "HTTP client, cURL, headers, URLs and query strings", "developer", "globe", "🌐"),
    ("network", "Network & IP", "Subnets, CIDR ranges and IP addresses", "developer", "network", "📡"),
    ("regex", "Regex", "Test, escape and extract with regular expressions", "developer", "regex", "🎯"),
    ("config-gen", "Config & File Generators", "Docker, CI, server configs, README and licenses", "developer", "settings-2", "🛠️"),
    ("web-meta", "Web Metadata", "Meta tags, robots.txt, sitemaps and manifests", "developer", "tags", "🏷️"),
    ("git", "Git & Versions", "Git commands, commits, branches and semver", "developer", "git-branch", "🌿"),
    ("ids-time", "IDs & Timestamps", "UUID, ULID, Nano ID, Unix time and cron", "developer", "fingerprint", "🆔"),
    ("case", "Case Converters", "camelCase, snake_case, Title Case and slugs", "developer", "case-sensitive", "🔠"),
    ("validators", "Validators", "Check cards, IBAN, ISBN, emails, XML and schemas", "developer", "badge-check", "✅"),
    ("dev-ref", "References & Playgrounds", "Playgrounds, references, diff and code images", "developer", "book-open", "📚"),
    # Design
    ("color", "Color Tools", "Palettes, pickers, contrast and color converters", "design", "palette", "🎨"),
    ("gradients", "Gradients", "Linear, radial, conic and animated gradients", "design", "blend", "🌈"),
    ("css-gen", "CSS Generators", "Shadows, buttons, layouts, animations and effects", "design", "brush", "🖌️"),
    ("typography", "Type & Layout", "Type scales, fonts, spacing and unit math", "design", "type", "🔤"),
    ("svg", "SVG Tools", "View, optimize and generate SVG", "design", "pen-tool", "📐"),
    ("gen-art", "Generative Art & Avatars", "Generative art, avatars and identicons", "design", "sparkles", "🖼️"),
    # Media
    ("audio", "Audio Editing", "Trim, join, speed, pitch and clean audio", "media", "audio-waveform", "🎧"),
    ("video", "Video Editing", "Trim, crop, compress and convert video", "media", "clapperboard", "🎬"),
    ("record", "Record & Capture", "Record screen, webcam and voice", "media", "mic", "🎙️"),
    ("sound-gen", "Sound Generators", "Tones, noise, metronome and beats", "media", "headphones", "🎵"),
    # Security
    ("passwords", "Passwords & Secrets", "Strong passwords, passphrases, PINs and keys", "security", "key-round", "🔑"),
    ("crypto", "Encryption & Hashes", "Encrypt files, hashes, key pairs, JWT and 2FA", "security", "shield-check", "🛡️"),
    ("ciphers", "Ciphers & Codes", "Classic ciphers: Caesar, Vigenère, XOR and more", "security", "lock-keyhole", "🗝️"),
    ("privacy", "Privacy & Metadata", "See and strip hidden metadata, redact", "security", "eye-off", "🕶️"),
    # Social
    ("social-img", "Social Images", "Post, story, banner and thumbnail sizes", "social", "camera", "📸"),
    ("social-text", "Captions & Posts", "Captions, hashtags, threads and links", "social", "hash", "💬"),
    ("seo", "SEO & Previews", "SERP and Open Graph previews, schema markup", "social", "search-check", "📣"),
    # Text
    ("text-edit", "Clean & Edit Text", "Clean, sort, dedupe and reshape lines", "text", "align-left", "📝"),
    ("text-count", "Counters & Analysis", "Words, characters, reading time and style checks", "text", "chart-column", "🔢"),
    ("text-extract", "Extract from Text", "Pull out URLs, emails, numbers and hashtags", "text", "filter", "🪣"),
    ("markdown", "Markdown", "Edit, preview and convert Markdown", "text", "heading", "Ⓜ️"),
    ("fancy-text", "Fancy & Unicode Text", "Bold, cursive, bubble, upside-down and more", "text", "text-cursor-input", "🅰️"),
    ("ai-writing", "AI Writing", "Summarize, translate, paraphrase and fix grammar on-device", "text", "bot", "🤖"),
    ("compare", "Compare & Diff", "Compare text and files side by side", "text", "git-compare-arrows", "↔️"),
    ("word-play", "Word Play", "Anagrams, palindromes, Lorem Ipsum and word clouds", "text", "puzzle", "🎲"),
    # Business
    ("biz-docs", "Invoices & Documents", "Invoices, receipts, quotes and purchase orders", "business", "receipt", "🧾"),
    ("biz-calc", "Business Calculators", "Margins, break-even, inventory and payroll", "business", "briefcase", "💼"),
    ("marketing", "Marketing & Growth", "ROAS, CTR, CPM, churn, NPS and A/B tests", "business", "megaphone", "📈"),
    # File
    ("archives", "ZIP & Archives", "Create, extract and browse ZIP archives", "file", "file-archive", "🗂️"),
    ("file-utils", "File Utilities", "Detect types, compare, rename and analyze files", "file", "folder-cog", "📁"),
    # Money
    ("savings", "Savings & Growth", "Interest, SIP, FD, retirement and inflation", "money", "piggy-bank", "💰"),
    ("loans", "Loans & Mortgages", "EMI, mortgage, car loans, APR and refinancing", "money", "landmark", "🏦"),
    ("investing", "Investing & Stocks", "Stocks, dividends, NPV, IRR and real estate", "money", "trending-up", "📈"),
    ("budget", "Budget & Income", "Salary, tax, net worth and budgets", "money", "wallet", "👛"),
    ("shopping", "Shopping & Bills", "Discounts, tips, split bills, GST and fuel costs", "money", "shopping-bag", "🛍️"),
    # Math & Science
    ("math-basic", "Math & Algebra", "Percentages, fractions, equations and number theory", "math", "calculator", "➗"),
    ("geometry", "Geometry & Trig", "Shapes, areas, volumes, triangles and slopes", "math", "triangle-right", "📐"),
    ("statistics", "Statistics & Probability", "Averages, deviation, distributions and regression", "math", "sigma", "📊"),
    ("physics", "Physics", "Motion, energy, force, waves and sound", "math", "atom", "🚀"),
    ("chemistry", "Chemistry", "Molar mass, molarity, pH and gas laws", "math", "flask-round", "⚗️"),
    ("electronics", "Electronics", "Ohm's law, resistors, LEDs and batteries", "math", "zap", "🔋"),
    # Everyday
    ("units", "Unit Converters", "Length, weight, temperature, pressure and 30 more", "everyday", "ruler", "📏"),
    ("date-time", "Date & Time", "Date differences, time zones, ages and calendars", "everyday", "calendar-days", "📅"),
    ("timers", "Timers & Clocks", "Stopwatch, countdown, Pomodoro and world clock", "everyday", "timer", "⏱️"),
    ("qr-barcode", "QR Codes & Barcodes", "Make and scan QR codes and barcodes", "everyday", "qr-code", "🔳"),
    ("random", "Random Generators", "Numbers, names, dice, pickers and words", "everyday", "dices", "🎲"),
    ("health", "Health & Fitness", "BMI, calories, macros, sleep and workouts", "everyday", "heart-pulse", "💪"),
    ("study", "Study & School", "Grades, GPA, attendance, flashcards and typing", "everyday", "graduation-cap", "🎓"),
    ("home-diy", "Home & DIY", "Paint, tiles, concrete, roofs and solar", "everyday", "hammer", "🏠"),
    ("productivity", "Productivity", "Kanban, habits, links and email signatures", "everyday", "kanban-square", "🗓️"),
    ("device", "Screen & Device Tests", "Keyboard, screen, pixels, DPI and resolution", "everyday", "monitor-check", "🖥️"),
    ("fun", "Fun & Lifestyle", "Zodiac signs, moon phase, life in weeks", "everyday", "moon-star", "🌙"),
]

# Ordered (category id, regex). First match wins, so specific rules come before broad ones.
RULES = [
    # --- pinned exceptions (names that broader rules below would misfile)
    ("loans", r"^Effective Annual Rate"),
    ("css-gen", r"^(CSS Filter|Link Hover Effect|Glow Effect) Generator$"),
    ("text-edit", r"^(Filter Lines|Smart Quotes to Straight|Lines to Comma Separated List|Comma Separated to Lines)$"),
    ("text-extract", r"^Extract Hashtags$"),
    ("social-text", r"^Hashtag (Formatter|Generator)$"),
    ("file-utils", r"^(Hex Viewer|File Size Analyzer|Batch Rename)$"),
    ("img-edit", r"^(Auto Contrast|Brightness & Contrast|Image Color Replacer)$"),
    ("electronics", r"^Resistor Color Code"),
    ("study", r"^(Marks Percentage Calculator|CGPA to Percentage Converter|Percentage to CGPA Converter)$"),
    ("health", r"^(Waist to Hip Ratio Calculator|Body Surface Area Calculator)$"),
    ("date-time", r"^(Time Zone Converter|Calendar Generator)$"),
    ("physics", r"^(Wavelength Frequency Calculator|Density Calculator)$"),
    ("units", r"^(Frequency|Density) Converter$"),
    # --- PDF
    ("pdf-scan", r"^(Document Scanner|ID Card Scanner|Compress PDF)$"),
    ("pdf-secure", r"^(Protect PDF|Unlock PDF|Change PDF Password|Restrict PDF Permissions|Redact PDF.*|Remove PDF Metadata)$"),
    ("pdf-inspect", r"^(PDF Viewer|PDF Presentation Mode|Compare PDFs|PDF Metadata|PDF Size Analyzer|PDF Word Counter|PDF Page Counter|PDF Page Size.*|PDF Structure Inspector|PDF Version Checker|PDF Font Inspector|PDF Color Space Inspector)$"),
    ("pdf-convert", r"^(Images|Text|Markdown|Word|PowerPoint|HTML|Excel) to PDF$|^PDF to |^Extract PDF Images$|^PDF Attachment Extractor$|^PDF Screenshot$"),
    ("pdf-edit", r"^(PDF Studio|PDF Editor|PDF Annotator|Sign PDF|Flatten PDF Form|Add Watermark|Add Page Numbers|PDF Header & Footer|Add Date to PDF|Bates Numbering|Crop PDF|Resize PDF Pages|Add Margins to PDF)$"),
    ("pdf-pages", r"PDF|Pages|Page Organizer|Merge Front"),
    # --- Spreadsheet / data
    ("excel", r"Excel"),
    ("mock-data", r"^Mock |^Random IP Address Generator$"),
    ("validators", r"^(Email Validator|Card Number Validator.*|IBAN Validator|ISBN Validator.*|JSON Schema Validator|XML Validator|CSV Validator|JSON Validator)$"),
    ("compare", r"^(Diff Checker|Text Diff|Markdown Diff|File Compare|JSON Diff)$"),
    ("statistics", r"^(Statistics Calculator|Standard Deviation Calculator|Percentile Calculator|Average Calculator|Weighted Average|Z-Score|Normal Distribution|Binomial Probability|Probability Calculator|Confidence Interval|Sample Size|Margin of Error|Correlation Coefficient|Linear Regression|AB Test)"),
    ("data-convert", r"^(CSV to JSON|JSON to CSV|YAML ⇄ JSON|XML to JSON|JSON to XML|CSV to SQL Insert|JSON to SQL Insert|TSV to CSV|CSV to TSV|CSV Delimiter Converter|Comma Separator|CSV to YAML|JSON to YAML)$"),
    ("csv", r"^CSV|^Duplicate Row|^Missing Value|^Column (Splitter|Merger)$|^Sort & Filter Data$"),
    ("json", r"^JSON (Studio|Formatter|Viewer|Schema Generator|Minifier|Sort Keys|Flatten|Unflatten|Escape|Unescape|Path Finder|Merge)$|^JSONPath|^JS Object to JSON$"),
    # --- Developer
    ("regex", r"^Regex"),
    ("case", r"^(camelCase|PascalCase|snake_case|kebab-case|CONSTANT_CASE|dot\.case|path/case|lowercase|UPPERCASE|Title Case|Sentence case|Case Converter|Alternating Case Converter|Slug Generator)$"),
    ("network", r"Subnet|CIDR|IPv6|IP Address Converter|IP Range"),
    ("ids-time", r"^(UUID|Nano ID|ULID|ObjectId|Snowflake|Timestamp Converter|Unix Timestamp|Cron Expression|ISO 8601)"),
    ("git", r"^Git |^Conventional Commit|^Semver|^GitHub URL|^chmod"),
    ("web-meta", r"^(Meta Tag Generator|robots\.txt Generator|Sitemap Generator|Web App Manifest Generator|Security TXT Generator|LLMs TXT Generator|HTML Boilerplate Generator)$"),
    ("config-gen", r"^(gitignore|License|README|Changelog|Dockerfile|Docker Compose|GitHub Actions Workflow|EditorConfig|Gitattributes|Package JSON|TSConfig|Prettier Config|ESLint Config|Makefile|Nginx Config|Apache Virtual Host|Caddyfile|Redirect Rules|Security Headers|Content Security Policy|Systemd Service|Kubernetes Deployment|SSH Config) Generator$"),
    ("web-api", r"^(HTTP |cURL|fetch\(\)|Axios|HTTPie|MIME Type|User-Agent|URL Parser|URL Cleaner|UTM |Query String|Cookie Parser|Postman to cURL|OpenAPI to Markdown)"),
    ("encode", r"^(Base64 (Encoder|Decoder)|URL (Encoder|Decoder)|HTML (Encoder|Decoder)|Hex (Encoder|Decoder)|Text ⇄|Unicode Escape|Base32|ROT13|Punycode|Base64URL|String Escape|Morse Code|JWT Decoder)"),
    ("code-format", r"^(SQL Formatter|SQL Minifier|YAML Formatter|XML Formatter|HTML Formatter|HTML Minifier|CSS Formatter|CSS Minifier|GraphQL Formatter|Remove Code Comments|Indentation Converter)$"),
    ("code-convert", r"^JSON to |^(TOML|ENV|Properties|INI) to JSON$|^Markdown Table (to CSV|Formatter)$|^HTML Table to CSV$|^SQL Insert to CSV$|^SQL (Insert|IN Clause) Generator$|^HTML to JSX$|^SVG to (JSX|Data URI)$|^Lines to Array|^Docker Run to Compose$"),
    ("dev-ref", r"^(ASCII Table|HTML / CSS / JS Playground|CSS Playground|JavaScript Playground|Code to Image|Keyboard Inspector|Browser Info|Whitespace Visualizer|Unicode Character Inspector|HTTP Status Codes)$"),
    # --- Security
    ("ciphers", r"Cipher$|^Caesar|^NATO Phonetic"),
    ("crypto", r"^(Encrypt|Decrypt) |Hash|Checksum|Key Pair|SSH Key|RSA Key|JWT Generator|2FA Code|Token Inspector"),
    ("passwords", r"Password|Passphrase|PIN Generator|Random Hex|Random Base64|Random String|Secret Key"),
    ("privacy", r"EXIF|^Remove Metadata$|^File Inspector$|^Blur & Redact$|^Text Redactor$"),
    # --- Social / SEO
    ("seo", r"^(Schema Markup|Hreflang|SERP Snippet|Open Graph Preview)"),
    ("social-img", r"^(Social Image|Instagram|X / Twitter|LinkedIn (Post|Banner)|YouTube (Thumbnail|Banner)|Profile Picture|Open Graph Image|Thumbnail Generator|Carousel Splitter)"),
    ("social-text", r"^(Social Character Counter|Caption Formatter|Line Break Formatter|Hashtag|Thread Splitter|WhatsApp Link|YouTube Timestamp)"),
    # --- Media
    ("record", r"Recorder$|^Webcam Photo$|^Screenshot Studio$"),
    ("sound-gen", r"^(Tone Generator|White / Pink / Brown Noise|Metronome|Frequency Sweep|Binaural Beats|DTMF Tone Generator)$"),
    ("video", r"Video|^Images to GIF$"),
    ("audio", r"Audio|Waveform|Spectrogram|Tempo|Pitch Shifter|Remove Silence|Stereo"),
    # --- Image
    ("img-icons", r"Favicon|^Image to ICO$|^App Icon"),
    ("img-frame", r"^(Add Border & Frame|Rounded Corners|Circle Crop|Browser Mockup|macOS Window Frame|Windows Window Frame|Phone Mockup|Laptop Mockup|Polaroid Frame)$"),
    ("img-combine", r"^(Image Splitter|Image Combiner|Contact Sheet|Stitch |Sprite Sheet|GIF Maker|GIF Frame Extractor)"),
    ("img-text", r"^(Meme Generator|Add Caption to Image|Add Text to Image|Image Watermark|Image to ASCII Art)$"),
    ("img-bg", r"Background|^Signature Extractor$|^Green Screen|^Mesh Gradient|^Pattern Generator$|^Noise Texture|^CSS Pattern|^Placeholder Image"),
    ("img-inspect", r"^(Image Metadata|Color Extractor|Palette from Image|Image Dimensions|Image Compare|Image Histogram|Average Color of Image|AI Image Detector|Image Viewer|Color Blindness)"),
    ("img-convert", r"^(Image Converter|JPG to|PNG to|WebP to|AVIF to|BMP to|GIF to PNG|SVG to PNG|Image to Base64|Base64 to Image|Image Embed Code|Image Uploader)"),
    ("img-compress", r"^(Image Compressor|Image Resizer|Image Optimizer|Batch |Rotate, Flip & Crop)"),
    ("img-effects", r"Effect|Filter|Grayscale|Sepia|Invert|Posterize|Threshold|Edge Detection|Sketch|Halftone|Pixelate|Colorize|Vignette|Film Grain|Solarize|Hue Shift|Pixel Art|Duotone"),
    # --- Design
    ("gradients", r"Gradient"),
    ("svg", r"^SVG|^Badge Generator$"),
    ("gen-art", r"^(NFT Art|Generative Art|Pixel Avatar|Identicon)"),
    ("color", r"Color|Palette|HEX to|RGB to|HSL to|CMYK to|Kelvin to|Tailwind|Contrast"),
    ("typography", r"^(Type Scale|Font|Responsive Font|Spacing Calculator|CSS clamp|px ⇄|Viewport Unit|8px Grid|Golden Ratio|Typography Unit|Aspect Ratio|Text Shadow Generator)"),
    ("css-gen", r"CSS|^Border Radius$|^(Shadow|Glassmorphism|Neumorphism|Neo-Brutalism|Clip Path|Cubic Bezier|Flexbox|Toggle Switch|Custom Scrollbar|Text Stroke) Generator$"),
    # --- Text
    ("ai-writing", r"^(Text Summarizer|Text Translator|Grammar Fixer|Paraphrasing Tool|Tone Changer|Language Detector|AI Text Detector|On-Device AI Chat|Text to Speech)$"),
    ("markdown", r"Markdown|^Text to HTML Paragraphs$"),
    ("text-extract", r"^Extract |^Keyword Extractor$"),
    ("fancy-text", r"(Fancy|Bold|Italic|Cursive|Zalgo|Full Width) Text|Strikethrough|Upside Down|Small Caps|Bubble Text|Leetspeak|Pig Latin|Bionic|Braille|ASCII Banner|Comment Banner"),
    ("word-play", r"^(Anagram|Palindrome|Lorem Ipsum|Word Cloud|Word Scrambler|Text Repeater)"),
    ("text-count", r"Counter|Reading Time|Analyzer|Duplicate Word|Repeated Phrase|Frequency|Passive Voice|Filler Word|Density"),
    # --- Business
    ("biz-docs", r"Invoice|Receipt|Quote|Bill Generator|Expense Report|Packing Slip|Purchase Order|Credit Note"),
    ("marketing", r"^(ROAS|Conversion Rate|CTR|CPM|CPC|Customer|Churn|Engagement|NPS|YouTube Earnings|Price Elasticity)"),
    ("biz-calc", r"^(Profit Margin|Markup|Break-Even|Revenue|Commission|Payback|Depreciation|Overtime|Startup Runway|Economic Order|Inventory|Reorder|Financial Ratios|Contribution Margin|Ecommerce Profit|Late Fee|Time Card|Freelance Rate|Gratuity)"),
    # --- File
    ("archives", r"ZIP|Archive"),
    # --- Money
    ("loans", r"Loan|EMI|Mortgage|Home Affordability|Rent vs Buy|Refinance|APR|Effective Annual Rate|Interest Rate Calculator|Credit Card Payoff|Debt to Income"),
    ("investing", r"Dividend|Stock|Position Size|NPV|IRR|Rental Yield|Cap Rate|CAGR|ROI Calculator|Future Value|Present Value|Rule of 72"),
    ("budget", r"Salary|Hourly|Income Tax|Net Worth|Budget|Emergency Fund"),
    ("savings", r"Interest|SIP|FD Calculator|PPF|RD Calculator|Retirement|Lumpsum|SWP|Inflation|Savings Goal"),
    ("shopping", r"^(Discount|Tip|Split Bill|Unit Price|VAT|Trip Expense|Cost per Use|Subscription Cost|Fuel Cost|Electricity Cost|Mileage|EV Charging|Gold Jewellery)"),
    # --- Math & Science
    ("electronics", r"Ohm's Law|Resistor|Voltage Divider|LED |Watts Volts|Battery Life"),
    ("chemistry", r"Molar|Periodic Table|Dilution|pH Calculator|Ideal Gas|Half-Life|Specific Heat"),
    ("physics", r"Speed Distance|Wavelength|Kinetic|Potential Energy|Force Calculator|Momentum|Density Calculator|Projectile|Free Fall|Work and Power|Pendulum|Gravitational|Decibel"),
    ("geometry", r"Pythagorean|Triangle Calculator|Circle Calculator|Polygon|3D Shape|Surface Area|Slope|Trigonometry|Area & Perimeter"),
    ("math-basic", r"Percent|Ratio Calculator|Proportion|Prime|GCD|Factorial|Exponent|Logarithm|Modulo|Quadratic|Fraction|Matrix|Cubic|Equation|Big Number|Permutation|Factors|Fibonacci|Sequence|Long Division|Binary Calculator|Hex Calculator|Scientific|Significant|Rounding|Number Base|Roman Numeral|Number to Words|Amount in Words|Comma"),
    # --- Everyday
    ("units", r"Converter$|^Unit Converter$|^Bytes"),
    ("timers", r"Stopwatch|Countdown|Pomodoro|World Clock"),
    ("qr-barcode", r"QR|Barcode|EAN|UPC"),
    ("random", r"^Random|Dice|Username Generator"),
    ("health", r"BMI|Calorie|Sleep|Water Intake|Body|Ideal Weight|BMR|Macro|Protein|Heart Rate|Ovulation|Period Calculator|Pregnancy|Waist|Lean|Steps|One Rep|Weight Loss|Running Pace"),
    ("study", r"GPA|Attendance|Marks|Grade|Test Score|CGPA|Flashcards|Typing Speed"),
    ("home-diy", r"^(Paint|Tile|Wallpaper|Concrete|Brick|Gravel|Roof|Stair|Square Footage|AC Size|Solar Panel|Water Tank|Board Foot|Tire Size)"),
    ("device", r"Keyboard Tester|Dead Pixel|Screen Ruler|DPI|Resolution|Download Time"),
    ("productivity", r"Kanban|Habit|Mailto|SMS Link|Email Signature|Calendar Event|Google Maps Link"),
    ("fun", r"Zodiac|Moon Phase|Life in Weeks"),
    ("productivity", r"Link Generator$|Signature Generator$"),
    ("date-time", r"Time|Date|Day|Week|Age|Duration|Calendar|Leap Year"),
]

# Group default when no rule matches (by the tool's first catalog group)
DEFAULT = {
    "pdf": "pdf-pages", "image": "img-edit", "data": "csv", "developer": "dev-ref", "design": "css-gen",
    "media": "audio", "security": "passwords", "social": "social-text", "text": "text-edit",
    "business": "biz-calc", "file": "file-utils", "everyday": "date-time",
}
