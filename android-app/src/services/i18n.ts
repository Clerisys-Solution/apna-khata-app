export type LanguageCode = 'en' | 'hi' | 'or' | 'hinglish' | 'mr' | 'gu';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'hi', label: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'or', label: 'Odia', nativeName: 'ଓଡ଼ିଆ' },
  { code: 'hinglish', label: 'Hinglish', nativeName: 'Hinglish' },
  { code: 'en', label: 'English', nativeName: 'English' },
  { code: 'mr', label: 'Marathi', nativeName: 'मराठी' },
  { code: 'gu', label: 'Gujarati', nativeName: 'ગુજરાતી' },
];

export const REGIONAL_NUMERALS: Record<LanguageCode, string[]> = {
  en: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
  hinglish: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'],
  hi: ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'],
  or: ['୦', '୧', '୨', '୩', '୪', '୫', '୬', '୭', '୮', '୯'],
  mr: ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'],
  gu: ['૦', '૧', '૨', '૩', '૪', '૫', '૬', '૭', '૮', '૯'],
};

export const DICTIONARY: Record<LanguageCode, Record<string, string>> = {
  en: {
    // Nav
    nav_dashboard: 'Dashboard',
    nav_customers: 'Customers',
    nav_stock: 'Inventory',
    nav_inventory: 'Inventory',
    nav_reports: 'Reports',
    nav_settings: 'Settings',
    // Dashboard Stats
    cash_counter: 'Cash Counter (Galla)',
    sales_today: 'sales today',
    quick_sale: '+ Quick Sale',
    walkin_cleared: 'Instant walk-in sales cleared',
    total_to_collect: 'TOTAL TO COLLECT',
    today_received: 'TODAY RECEIVED',
    accounts_pending: 'accounts pending',
    cash_upi_cleared: 'Cash & UPI cleared',
    est_net_profit: 'ESTIMATED NET PROFIT',
    cash_in_hand: 'Cash In Hand',
    profit_explainer: 'Calculated on sold items margin & collected receipts',
    profitable: 'Profitable',
    stock_tracker: 'Stock Tracker',
    stock_stepper: 'Quick sell stepper',
    audit_reports: 'Audit Reports',
    monthly_annual: 'Monthly & annual PDF',
    top_pending_dues: 'Top Pending Dues',
    all_clear_dues: 'All Clear! No Outstanding Dues',
    view_all: 'View All',
    remind: 'Remind',
    due: 'Due',
    settled: 'Settled',
    // Filters
    filter_today: 'Today',
    filter_week: 'Week',
    filter_month: 'Month',
    filter_all_time: 'All Time',
    filter_all: 'All',
    filter_only_dues: 'Only Dues',
    filter_recent: 'Recent',
    // Actions & Customer
    you_gave: 'YOU GAVE (DUE +)',
    you_got: 'YOU RECEIVED (GOT -)',
    add_customer: '+ Add Customer',
    add_vendor: '+ Add Vendor',
    search_placeholder: 'Search customer by name or phone...',
    search_customer_placeholder: 'Search customer by name or phone...',
    select_all_due: 'Select All Due',
    no_customers: 'No Customers Found',
    export_pdf_csv: 'Export (PDF / CSV)',
    // Stock / Inventory
    inventory_title: 'Inventory',
    store_products: 'Store Products',
    vendor_dues: 'Vendor Dues',
    add_product: '+ Add Product',
    add_supplier: '+ Add Supplier',
    export_inventory: 'Export',
    no_inventory: 'No inventory items added yet',
    // Supplier / Purchases
    stock_buys: 'Stock Purchases',
    total_payable: 'TOTAL PAYABLE',
    total_paid: 'TOTAL PAID',
    supplier_payable_dues: 'Supplier Payable Dues',
    // Reports
    reports_title: 'Audit Reports & Data Backup',
    annual_audit: 'Compile & Archive Annual Audit PDF',
    daily_closing_slip: 'Daily Closing Summary Slip (80mm Thermal)',
    gross_sales: 'Gross Sales',
    cash_in: 'Cash In',
    pending_due: 'Pending Due',
    download_report: 'Download Business Report',
    backup_data: 'Backup Data',
    restore_data: 'Restore Data',
  },
  hi: {
    // Nav
    nav_dashboard: 'डैशबोर्ड',
    nav_customers: 'ग्राहक खाता',
    nav_stock: 'दुकान का सामान',
    nav_inventory: 'दुकान का सामान',
    nav_reports: 'हिसाब किताब',
    nav_settings: 'सेटिंग्स',
    // Dashboard Stats
    cash_counter: 'दुकान का गल्ला',
    sales_today: 'बिक्री आज',
    quick_sale: '+ नगद बिक्री',
    walkin_cleared: 'नगद ग्राहक बिक्री दर्ज',
    total_to_collect: 'मार्केट से लेना है (बाकी)',
    today_received: 'आज मिला (जमा)',
    accounts_pending: 'ग्राहकों का बाकी',
    cash_upi_cleared: 'नगद व UPI प्राप्त',
    est_net_profit: 'अनुमानित शुद्ध मुनाफा',
    cash_in_hand: 'हाथ में नगद',
    profit_explainer: 'सामान के मार्जिन और आज की जमा पर आधारित',
    profitable: 'मुनाफे में',
    stock_tracker: 'स्टॉक रजिस्टर',
    stock_stepper: 'तुरंत सामान घटाएं',
    audit_reports: 'खाता रिपोर्ट व PDF',
    monthly_annual: 'महीने व साल का हिसाब',
    top_pending_dues: 'बड़ा बाकी वाले ग्राहक',
    all_clear_dues: 'सब चुकता! कोई बाकी नहीं',
    view_all: 'सब देखें',
    remind: 'याद दिलाएं',
    due: 'बाकी',
    settled: 'चुकता',
    // Filters
    filter_today: 'आज',
    filter_week: 'इस हफ्ते',
    filter_month: 'इस महीने',
    filter_all_time: 'कुल हिसाब',
    filter_all: 'सभी',
    filter_only_dues: 'सिर्फ बाकी',
    filter_recent: 'हाल के लेनदेन',
    // Actions & Customer
    you_gave: 'आपने दिया (उधार +)',
    you_got: 'आपको मिला (जमा -)',
    add_customer: '+ नया ग्राहक जोड़ें',
    add_vendor: '+ नया महाजन जोड़ें',
    search_placeholder: 'ग्राहक का नाम या मोबाइल नंबर खोजें...',
    search_customer_placeholder: 'ग्राहक का नाम या मोबाइल नंबर खोजें...',
    select_all_due: 'सभी बाकी चुनें',
    no_customers: 'कोई ग्राहक नहीं मिला',
    export_pdf_csv: 'एक्सपोर्ट (PDF / CSV)',
    // Stock / Inventory
    inventory_title: 'दुकान का सामान',
    store_products: 'स्टॉक सामान',
    vendor_dues: 'महाजन की बाकी',
    add_product: '+ नया सामान जोड़ें',
    add_supplier: '+ नया महाजन जोड़ें',
    export_inventory: 'सामान लिस्ट डाउनलोड',
    no_inventory: 'अभी कोई सामान नहीं जोड़ा गया',
    // Supplier / Purchases
    stock_buys: 'सामान की खरीद',
    total_payable: 'कुल देना बाकी',
    total_paid: 'कुल चुकता किया',
    supplier_payable_dues: 'महाजन का देना बाकी',
    // Reports
    reports_title: 'खाता रिपोर्ट व बैकअप',
    annual_audit: 'सालाना ऑडिट PDF',
    daily_closing_slip: 'दैनिक क्लोजिंग पर्ची (80mm)',
    gross_sales: 'कुल बिक्री',
    cash_in: 'नगद जमा',
    pending_due: 'बाकी उधार',
    download_report: 'रिपोर्ट डाउनलोड',
    backup_data: 'डेटा बैकअप लें',
    restore_data: 'डेटा रिस्टोर करें',
  },
  or: {
    // Nav
    nav_dashboard: 'ଡ୍ୟାସବୋର୍ଡ',
    nav_customers: 'ଗ୍ରାହକ ଖାତା',
    nav_stock: 'ଦୋକାନ ସାମଗ୍ରୀ',
    nav_inventory: 'ଦୋକାନ ସାମଗ୍ରୀ',
    nav_reports: 'ହିସାବ କିତାବ',
    nav_settings: 'ସେଟିଂସ୍',
    // Dashboard Stats
    cash_counter: 'ଦୋକାନ ଗଲ୍ଲା କାଉଣ୍ଟର',
    sales_today: 'ବିକ୍ରି ଆଜି',
    quick_sale: '+ ନଗଦ ବିକ୍ରି',
    walkin_cleared: 'ନଗଦ ବିକ୍ରି ହିସାବ ସଫଳ',
    total_to_collect: 'ମୋଟ ବାକି ଆଦାୟ (ଉଧାର)',
    today_received: 'ଆଜି ଆଦାୟ ହେଲା (ଜମା)',
    accounts_pending: 'ଜଣଙ୍କର ବାକି ଅଛି',
    cash_upi_cleared: 'ନଗଦ ଓ UPI ଜମା',
    est_net_profit: 'ଆନୁମାନିକ ଲାଭ / ମୁନାଫା',
    cash_in_hand: 'ହସ୍ତଗତ ନଗଦ ଟଙ୍କା',
    profit_explainer: 'ସାମଗ୍ରୀ ମାର୍ଜିନ୍ ଓ ଆଦାୟ ଟଙ୍କା ଉପରେ ଆଧାରିତ',
    profitable: 'ଲାଭରେ ଅଛି',
    stock_tracker: 'ଷ୍ଟକ୍ ରେଜିଷ୍ଟର',
    stock_stepper: 'ସାମଗ୍ରୀ ଯୋଡନ୍ତୁ/କମାନ୍ତୁ',
    audit_reports: 'ଅଡିଟ୍ ଓ PDF ରିପୋର୍ଟ',
    monthly_annual: 'ମାସିକ ଓ ବାର୍ଷିକ ହିସାବ',
    top_pending_dues: 'ବାକି ଥିବା ଗ୍ରାହକ ତାଲିକା',
    all_clear_dues: 'ସବୁ ଚୁକ୍ତା! କାହାରି ବାକି ନାହିଁ',
    view_all: 'ସବୁ ଦେଖନ୍ତୁ',
    remind: 'ମନେ ପକାନ୍ତୁ',
    due: 'ବାକି',
    settled: 'ପରିଶୋଧ',
    // Filters
    filter_today: 'ଆଜି',
    filter_week: 'ଏ ସପ୍ତାହ',
    filter_month: 'ଏ ମାସ',
    filter_all_time: 'ସମୁଦାୟ',
    filter_all: 'ସବୁ',
    filter_only_dues: 'କେବଳ ବାକି',
    filter_recent: 'ସଦ୍ୟ କାରବାର',
    // Actions & Customer
    you_gave: 'ଆପଣ ଦେଲେ (ବାକି +)',
    you_got: 'ଆପଣ ପାଇଲେ (ଜମା -)',
    add_customer: '+ ନୂଆ ଗ୍ରାହକ',
    add_vendor: '+ ମହାଜନ ଖାତା',
    search_placeholder: 'ଗ୍ରାହକଙ୍କ ନାମ ବା ଫୋନ୍ ନମ୍ବର ଖୋଜନ୍ତୁ...',
    search_customer_placeholder: 'ଗ୍ରାହକଙ୍କ ନାମ ବା ଫୋନ୍ ନମ୍ବର ଖୋଜନ୍ତୁ...',
    select_all_due: 'ସବୁ ବାକି ଚୟନ କରନ୍ତୁ',
    no_customers: 'କୌଣସି ଗ୍ରାହକ ମିଳିଲେ ନାହିଁ',
    export_pdf_csv: 'ଏକ୍ସପୋର୍ଟ (PDF / CSV)',
    // Stock / Inventory
    inventory_title: 'ଦୋକାନ ସାମଗ୍ରୀ',
    store_products: 'ଷ୍ଟକ୍ ସାମଗ୍ରୀ',
    vendor_dues: 'ମହାଜନ ବାକି',
    add_product: '+ ସାମଗ୍ରୀ ଯୋଡନ୍ତୁ',
    add_supplier: '+ ମହାଜନ ଯୋଡନ୍ତୁ',
    export_inventory: 'ସାମଗ୍ରୀ ଡାଉନଲୋଡ',
    no_inventory: 'କୌଣସି ସାମଗ୍ରୀ ଯୋଡା ହୋଇନାହିଁ',
    // Supplier / Purchases
    stock_buys: 'ମାଲ୍ କିଣା ଖାତା',
    total_payable: 'ମୋଟ ଦେବା ବାକି',
    total_paid: 'ମୋଟ ପରିଶୋଧ',
    supplier_payable_dues: 'ମହାଜନ ଦେବା ବାକି ତାଲିକା',
    // Reports
    reports_title: 'ହିସାବ ଅଡିଟ୍ ଓ ଡାଟା ବ୍ୟାକଅପ୍',
    annual_audit: 'ବାର୍ଷିକ ଅଡିଟ୍ PDF ଡାଉନଲୋଡ୍',
    daily_closing_slip: 'ଦୈନିକ କ୍ଲୋଜିଂ ସ୍ଲିପ୍ (୮୦ମିମି)',
    gross_sales: 'ମୋଟ ବିକ୍ରି',
    cash_in: 'ନଗଦ ଜମା',
    pending_due: 'ବାକି ଉଧାର',
    download_report: 'ରିପୋର୍ଟ ଡାଉନଲୋଡ୍',
    backup_data: 'ଡାଟା ବ୍ୟାକଅପ୍ ନିଅନ୍ତୁ',
    restore_data: 'ଡାଟା ଫେରାନ୍ତୁ (ରିଷ୍ଟୋର୍)',
  },
  hinglish: {
    // Nav
    nav_dashboard: 'Dashboard',
    nav_customers: 'Customer Khata',
    nav_stock: 'Dukaan Stock',
    nav_inventory: 'Dukaan Stock',
    nav_reports: 'Hisab Kitab',
    nav_settings: 'Settings',
    // Dashboard Stats
    cash_counter: 'Dukaan Ka Galla',
    sales_today: 'sales aaj',
    quick_sale: '+ Counter Sale',
    walkin_cleared: 'Cash sale turant jama',
    total_to_collect: 'Market Se Lena Hai',
    today_received: 'Aaj Mila (Jama)',
    accounts_pending: 'customers ka baki',
    cash_upi_cleared: 'Cash & UPI clear',
    est_net_profit: 'Andaza Net Profit',
    cash_in_hand: 'Galla Cash',
    profit_explainer: 'Bikri margin aur cash jama hisab se',
    profitable: 'Profitable',
    stock_tracker: 'Stock Register',
    stock_stepper: 'Quick maal update',
    audit_reports: 'Audit Reports & PDF',
    monthly_annual: 'Monthly aur yearly hisab',
    top_pending_dues: 'Sabse Zyada Baki Wale',
    all_clear_dues: 'Sab Clear! Koi Baki Nahi',
    view_all: 'Sab Dekhein',
    remind: 'WhatsApp Bhejo',
    due: 'Baki',
    settled: 'Clear',
    // Filters
    filter_today: 'Aaj',
    filter_week: 'Ye Hafta',
    filter_month: 'Ye Mahina',
    filter_all_time: 'Total',
    filter_all: 'Sabhi',
    filter_only_dues: 'Sirf Baki',
    filter_recent: 'Recent Entries',
    // Actions & Customer
    you_gave: 'Aapne Diya (Udhaar +)',
    you_got: 'Aapko Mila (Jama -)',
    add_customer: '+ Naya Customer',
    add_vendor: '+ Naya Wholesaler',
    search_placeholder: 'Customer ka naam ya number search karein...',
    search_customer_placeholder: 'Customer ka naam ya number search karein...',
    select_all_due: 'Sab Baki Select Karein',
    no_customers: 'Koi Customer Nahi Mila',
    export_pdf_csv: 'Export (PDF / CSV)',
    // Stock / Inventory
    inventory_title: 'Dukaan Stock',
    store_products: 'Stock Maal',
    vendor_dues: 'Dealer Baki',
    add_product: '+ Naya Item',
    add_supplier: '+ Naya Wholesaler',
    export_inventory: 'Stock List Download',
    no_inventory: 'Abhi tak koi item nahi joda',
    // Supplier / Purchases
    stock_buys: 'Maal Kharidi',
    total_payable: 'Total Dena Baki',
    total_paid: 'Total Paid',
    supplier_payable_dues: 'Dealer Baki List',
    // Reports
    reports_title: 'Hisab Kitab & Backup',
    annual_audit: 'Yearly Audit PDF',
    daily_closing_slip: 'Daily Closing Slip (80mm)',
    gross_sales: 'Total Sale',
    cash_in: 'Cash Inflow',
    pending_due: 'Pending Udhaar',
    download_report: 'Report Download',
    backup_data: 'Backup Lein',
    restore_data: 'Restore Karein',
  },
  mr: {
    // Nav
    nav_dashboard: 'डॅशबोर्ड',
    nav_customers: 'ग्राहक खाते',
    nav_stock: 'दुकानातील माल',
    nav_inventory: 'दुकानातील माल',
    nav_reports: 'हिशोब नोंद',
    nav_settings: 'सेटिंग्ज',
    // Dashboard Stats
    cash_counter: 'दुकानाचा गल्ला',
    sales_today: 'आजची विक्री',
    quick_sale: '+ रोख विक्री',
    walkin_cleared: 'रोख विक्री हिशोब नोंद',
    total_to_collect: 'बाजारातून येणे बाकी',
    today_received: 'आज जमा झाले',
    accounts_pending: 'ग्राहकांची उधारी बाकी',
    cash_upi_cleared: 'रोख व UPI द्वारे जमा',
    est_net_profit: 'अंदाजे निव्वळ नफा',
    cash_in_hand: 'हातातील रोख',
    profit_explainer: 'वस्तूंचा मार्जिन व आजच्या जमेवर आधारित',
    profitable: 'नफ्यात',
    stock_tracker: 'स्टॉक नोंदवही',
    stock_stepper: 'माल कमी-जास्त करा',
    audit_reports: 'ऑडिट अहवाल व PDF',
    monthly_annual: 'मासिक व वार्षिक हिशोब',
    top_pending_dues: 'जास्त उधारी असलेले ग्राहक',
    all_clear_dues: 'सर्व चुकता! कोणतीही बाकी नाही',
    view_all: 'सर्व पहा',
    remind: 'आठवण करा',
    due: 'बाकी',
    settled: 'पूर्ण जमा',
    // Filters
    filter_today: 'आज',
    filter_week: 'या आठवड्यात',
    filter_month: 'या महिन्यात',
    filter_all_time: 'एकूण हिशोब',
    filter_all: 'सर्व',
    filter_only_dues: 'फक्त बाकी',
    filter_recent: 'अलीकडील व्यवहार',
    // Actions & Customer
    you_gave: 'तुम्ही दिले (उधार +)',
    you_got: 'तुम्हाला मिळाले (जमा -)',
    add_customer: '+ नवीन ग्राहक',
    add_vendor: '+ नवीन व्यापारी',
    search_placeholder: 'ग्राहकाचे नाव किंवा नंबर शोधा...',
    search_customer_placeholder: 'ग्राहकाचे नाव किंवा नंबर शोधा...',
    select_all_due: 'सर्व बाकी निवडा',
    no_customers: 'कोणताही ग्राहक सापडला नाही',
    export_pdf_csv: 'एक्सपोर्ट (PDF / CSV)',
    // Stock / Inventory
    inventory_title: 'दुकानातील माल',
    store_products: 'स्टॉक माल',
    vendor_dues: 'व्यापारी देणे',
    add_product: '+ नवीन माल जोडा',
    add_supplier: '+ नवीन व्यापारी जोडा',
    export_inventory: 'माल यादी डाउनलोड',
    no_inventory: 'अद्याप कोणताही माल जोडलेला नाही',
    // Supplier / Purchases
    stock_buys: 'माल खरेदी',
    total_payable: 'एकूण देणे बाकी',
    total_paid: 'एकूण जमा केले',
    supplier_payable_dues: 'व्यापारी देणे बाकी',
    // Reports
    reports_title: 'हिशोब अहवाल व बॅकअप',
    annual_audit: 'वार्षिक ऑडिट PDF',
    daily_closing_slip: 'दैनिक क्लोजिंग पावती (80mm)',
    gross_sales: 'एकूण विक्री',
    cash_in: 'रोख जमा',
    pending_due: 'उधारी बाकी',
    download_report: 'अहवाल डाउनलोड करा',
    backup_data: 'डेटा बॅकअप घ्या',
    restore_data: 'डेटा पूर्ववत करा',
  },
  gu: {
    // Nav
    nav_dashboard: 'ડેશબોર્ડ',
    nav_customers: 'ગ્રાહક ખાતાવહી',
    nav_stock: 'દુકાનનો સ્ટોક',
    nav_inventory: 'દુકાનનો સ્ટોક',
    nav_reports: 'હિસાબ કિતાબ',
    nav_settings: 'સેટિંગ્સ',
    // Dashboard Stats
    cash_counter: 'દુકાનનો ગલ્લો',
    sales_today: 'આજનું વેચાણ',
    quick_sale: '+ રોકડ વેચાણ',
    walkin_cleared: 'રોકડ ગ્રાહક વેચાણ સફળ',
    total_to_collect: 'માર્કેટમાંથી લેવાના બાકી',
    today_received: 'આજે મળ્યા (જમા)',
    accounts_pending: 'ગ્રાહકોનું બાકી ખાતું',
    cash_upi_cleared: 'રોકડ અને UPI જમા',
    est_net_profit: 'અંદાજિત ચોખ્ખો નફો',
    cash_in_hand: 'હાથ પર રોકડ',
    profit_explainer: 'માલના માર્જિન અને જમા રકમ આધારિત',
    profitable: 'નફામાં',
    stock_tracker: 'સ્ટોક રજીસ્ટર',
    stock_stepper: 'સ્ટોક વધારો/ઘટાડો',
    audit_reports: 'ઓડિટ રિપોર્ટ્સ અને PDF',
    monthly_annual: 'માસિક અને વાર્ષિક હિસાબ',
    top_pending_dues: 'સૌથી વધુ બાકી ગ્રાહકો',
    all_clear_dues: 'બધું ચૂકતે! કોઈ બાકી નથી',
    view_all: 'બધા જુઓ',
    remind: 'યાદ અપાવો',
    due: 'બાકી',
    settled: 'ચૂકતે',
    // Filters
    filter_today: 'આજે',
    filter_week: 'આ અઠવાડિયે',
    filter_month: 'આ મહિને',
    filter_all_time: 'કુલ હિસાબ',
    filter_all: 'બધા',
    filter_only_dues: 'માત્ર બાકી',
    filter_recent: 'તાજેતરના વ્યવહારો',
    // Actions & Customer
    you_gave: 'તમે આપ્યા (ઉધાર +)',
    you_got: 'તમને મળ્યા (જમા -)',
    add_customer: '+ નવા ગ્રાહક',
    add_vendor: '+ વેપારી ઉમેરો',
    search_placeholder: 'ગ્રાહકનું નામ અથવા નંબર શોધો...',
    search_customer_placeholder: 'ગ્રાહકનું નામ અથવા નંબર શોધો...',
    select_all_due: 'તમામ બાકી પસંદ કરો',
    no_customers: 'કોઈ ગ્રાહક મળ્યા નથી',
    export_pdf_csv: 'એક્સપોર્ટ (PDF / CSV)',
    // Stock / Inventory
    inventory_title: 'દુકાનનો સ્ટોક',
    store_products: 'સ્ટોક પ્રોડક્ટ્સ',
    vendor_dues: 'વેપારી બાકી',
    add_product: '+ નવી પ્રોડક્ટ ઉમેરો',
    add_supplier: '+ નવા વેપારી ઉમેરો',
    export_inventory: 'સ્ટોક ડાઉનલોડ',
    no_inventory: 'હજુ સુધી કોઈ પ્રોડક્ટ ઉમેરાઈ નથી',
    // Supplier / Purchases
    stock_buys: 'માલ ખરીદી',
    total_payable: 'કુલ ચૂકવવાપાત્ર',
    total_paid: 'કુલ ચૂકવેલ',
    supplier_payable_dues: 'વેપારી ચૂકવવાપાત્ર બાકી',
    // Reports
    reports_title: 'ઓડિટ રિપોર્ટ્સ અને બેકઅપ',
    annual_audit: 'વાર્ષિક ઓડિટ PDF',
    daily_closing_slip: 'દૈનિક ક્લોઝિંગ સ્લિપ (80mm)',
    gross_sales: 'કુલ વેચાણ',
    cash_in: 'રોકડ આવક',
    pending_due: 'બાકી ઉધાર',
    download_report: 'રિપોર્ટ ડાઉનલોડ',
    backup_data: 'ડેટા બેકઅપ લો',
    restore_data: 'ડેટા પુનઃસ્થાપિત કરો',
  },
};

// Aliases to bridge legacy key names cleanly
const KEY_ALIASES: Record<string, string> = {
  dashboard: 'nav_dashboard',
  customers: 'nav_customers',
  stock: 'nav_stock',
  inventory: 'nav_inventory',
  reports: 'nav_reports',
  settings: 'nav_settings',
  totalCollect: 'total_to_collect',
  todayReceived: 'today_received',
  estimatedProfit: 'est_net_profit',
  cashInHand: 'cash_in_hand',
  youGave: 'you_gave',
  youGot: 'you_got',
  addCustomer: 'add_customer',
  addSupplier: 'add_vendor',
  searchPlaceholder: 'search_placeholder',
  vendorKhata: 'vendor_dues',
  stockBuys: 'stock_buys',
};

const LANG_KEY = 'apna_khata_selected_lang';
const LEGACY_LANG_KEY = 'apna_khata_selected_language_v1';
const USE_REGIONAL_NUMERALS_KEY = 'apna_khata_use_regional_digits';
const LEGACY_NUM_KEY = 'apna_khata_use_native_digits';

export const i18n = {
  getLanguage(): LanguageCode {
    if (typeof window === 'undefined') return 'hi';
    return (
      (localStorage.getItem(LANG_KEY) as LanguageCode) ||
      (localStorage.getItem(LEGACY_LANG_KEY) as LanguageCode) ||
      'hi'
    );
  },

  setLanguage(lang: LanguageCode): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(LANG_KEY, lang);
    localStorage.setItem(LEGACY_LANG_KEY, lang);
  },

  isRegionalNumeralsEnabled(): boolean {
    if (typeof window === 'undefined') return false;
    return (
      localStorage.getItem(USE_REGIONAL_NUMERALS_KEY) === 'true' ||
      localStorage.getItem(LEGACY_NUM_KEY) === 'true'
    );
  },

  setRegionalNumerals(enabled: boolean): void {
    if (typeof window === 'undefined') return;
    const val = enabled ? 'true' : 'false';
    localStorage.setItem(USE_REGIONAL_NUMERALS_KEY, val);
    localStorage.setItem(LEGACY_NUM_KEY, val);
  },

  // Contextual word translation
  t(key: string, fallback?: string): string {
    const lang = this.getLanguage();
    const resolvedKey = KEY_ALIASES[key] || key;
    return (
      DICTIONARY[lang]?.[resolvedKey] ||
      DICTIONARY.en[resolvedKey] ||
      fallback ||
      key
    );
  },

  // Number & Currency Formatter with Indian Comma notation + Regional Digits
  formatAmount(val: number, currency = '₹'): string {
    if (typeof val !== 'number' || isNaN(val) || !isFinite(val)) {
      return `${currency}0`;
    }
    const lang = this.getLanguage();
    const absVal = Math.abs(val);
    const formatted = absVal.toLocaleString('en-IN', {
      maximumFractionDigits: 2,
      minimumFractionDigits: absVal % 1 === 0 ? 0 : 2,
    });

    const standard = `${currency}${formatted}`;
    if (!this.isRegionalNumeralsEnabled()) return standard;

    const digits = REGIONAL_NUMERALS[lang];
    if (!digits) return standard;

    return standard.replace(/[0-9]/g, (d) => digits[parseInt(d, 10)]);
  },

  // Integer counts (e.g. 2 sales today -> २ बिक्री आज / ୨ ବିକ୍ରି ଆଜି)
  formatCount(val: number): string {
    if (typeof val !== 'number' || isNaN(val) || !isFinite(val)) {
      return '0';
    }
    const lang = this.getLanguage();
    const standard = val.toLocaleString('en-IN');
    if (!this.isRegionalNumeralsEnabled()) return standard;

    const digits = REGIONAL_NUMERALS[lang];
    if (!digits) return standard;

    return standard.replace(/[0-9]/g, (d) => digits[parseInt(d, 10)]);
  },
};

// Export dictionary and direct lookup helper
export const translations = DICTIONARY;

export function getTranslation(lang: LanguageCode, key: string, fallback?: string): string {
  const resolvedKey = KEY_ALIASES[key] || key;
  return (
    DICTIONARY[lang]?.[resolvedKey] ||
    DICTIONARY.en[resolvedKey] ||
    fallback ||
    key
  );
}

// Backward-compatible adapters
export const i18nService = {
  getCurrentLanguage(): LanguageCode {
    return i18n.getLanguage();
  },
  setLanguage(lang: LanguageCode): void {
    i18n.setLanguage(lang);
  },
  t(key: string, fallback?: string): string {
    return i18n.t(key, fallback);
  },
};

export const NumberFormatter = {
  isNativeScriptEnabled(): boolean {
    return i18n.isRegionalNumeralsEnabled();
  },
  setNativeScriptEnabled(enabled: boolean): void {
    i18n.setRegionalNumerals(enabled);
  },
  formatCurrency(amount: number, currencySymbol = '₹'): string {
    return i18n.formatAmount(amount, currencySymbol);
  },
  formatNumber(val: number): string {
    return i18n.formatCount(val);
  },
};
