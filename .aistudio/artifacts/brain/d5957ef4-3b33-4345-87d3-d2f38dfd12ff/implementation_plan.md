# Implementation Plan: Supplier Khata Analytics, 2-Tier Supplier Cards, Universal PDF/CSV Export, and Store Onboarding Architecture

This plan establishes the architecture and implementation steps to deliver:
1. **2-Tier Supplier List Cards**: Eliminates vendor name omission bugs by showing rank avatars, full vendor/company names, category/phone subtitles, payable balances, debt percentage badges, 1-tap WhatsApp reminders, and passbook navigation.
2. **Supplier Khata Analytics Tab**: Integrated behind a top-level segmented pill switcher featuring total payable balances per supplier, a top procurement categories Recharts donut/pie chart, and a monthly expenditure trend line chart (side-by-side grid on desktop, stacked on mobile).
3. **Universal Export Format Selector Modal**: Two high-impact choices ("PDF Statement" vs "Excel / CSV Spreadsheet") presented prior to any customer or supplier report export.
4. **Offline RFC 4180 CSV Engine**: Local generation of formatted spreadsheets with standard headers, proper date ranges, and direct device download with confirmation toasts.
5. **First-Run Store Onboarding & Demo Separation**: Dual-path onboarding ("Start My Real Store" with immediate shop details setup vs "Explore with Sample Demo Data"), sticky top `DemoModeBanner` with one-tap [Start Real Store] wipe, and isolated `MockDataSeeder`.
6. **Flutter/Android Codebase Parity**: High-fidelity Dart deliverables in `flutterCodebase.ts` matching all mobile requirements.

---

## User Clarifications Incorporated
- **CSV Delivery**: Direct file download to local device with success confirmation toast.
- **Real Store Onboarding**: Prompt for Shop Name, Owner & Phone immediately upon choosing "Start My Real Store".
- **Analytics Layout**: Side-by-side grid on desktop and stacked layout on mobile.

---

## Proposed Changes

### Module 1: Supplier Card Layout & Analytics Refactor
- **`src/components/SupplierListTile.tsx` & `src/components/SupplierKhataScreen.tsx`**:
  - Restructure supplier card into an executive 2-tier card:
    - **Row 1**: Left avatar/rank pill (`#1`, `#2` or initials), Middle: Vendor Name (15px bold #0F172A) + Contact & Category subtitle, Right: Payable Balance in Red (`₹XX,XXX`) or Green (`₹0 Settled`) with status tag.
    - **Row 2**: Separated by clean divider: Left debt percentage pill (`XX% of payables`), Right: WhatsApp quick reminder button and Passbook button.
  - In `SupplierKhataScreen.tsx`, implement the **Analytics** view behind the top segmented pill switcher (`Suppliers` | `Analytics`):
    - Top summary KPI cards (Total Purchases, Net Payables, Active Vendors, Cleared Accounts).
    - Grid layout (side-by-side on desktop, stacked on mobile):
      1. Recharts Donut/Pie Chart: Top procurement spend by product category with spend amounts and percentage legend.
      2. Recharts Line Chart: Monthly procurement expenditure trend comparing total purchases vs payments cleared.
    - Card list of total payable balances ranked by vendor debt.

### Module 2: Universal Export Modal & RFC 4180 CSV Service
- **`src/services/csvExport.ts`**:
  - Create dedicated RFC 4180 compliant CSV export engine:
    - `exportCustomerCsv(customer, transactions, dateRange)` with headers: `Date,Type,Amount (INR),Payment Mode,Notes,Balance Due`
    - `exportSupplierCsv(supplier, transactions, dateRange)` with headers: `Date,Bill Number,Purchase Amount (INR),Payment Made (INR),Net Payable`
    - Automated filename generation: `Customer_[Name]_[DateRange].csv` and `Supplier_[Name]_[DateRange].csv`.
    - Native client-side blob download trigger with filename hygiene.
- **`src/components/ExportFormatModal.tsx`**:
  - Universal bottom sheet/dialog displayed whenever the merchant initiates an export:
    - Option 1: **PDF Statement (Print & Share)** — routes to `StatementIntervalModal` with A4/Thermal options, UPI QR code, and print preview.
    - Option 2: **Excel / CSV Spreadsheet** — immediately queries local records for selected party, triggers RFC 4180 CSV generation, downloads file, and displays toast notification.
- Integrate `ExportFormatModal` across `CustomerDetailView.tsx` and `SupplierKhataScreen.tsx`.

### Module 3: First-Run Onboarding, Demo Banner & Clean Slate Architecture
- **`src/services/storage.ts`**:
  - Add storage keys:
    - `STORE_SETUP_COMPLETED`: boolean (default `false`)
    - `IS_DEMO_MODE`: boolean (default `false`)
  - Create isolated `MockDataSeeder`:
    - Move mock customers (Michael Chang, Sarah Jenkins, etc.), mock products, and mock suppliers into an explicit seeder function `seedDemoProvisionsStore()`.
    - Guard initial storage bootstrap so no mock records are inserted unless `isDemoMode === true` or explicitly requested.
  - Implement `clearAllStoreDataPreservingProfile()`:
    - Wipes customers, transactions, products, suppliers, supplier_transactions, and proof images.
    - Retains store branding (`businessName`, `ownerName`, `phone`, `address`, `upiId`, `gstin`).
    - Sets `isDemoMode = false` and `storeSetupCompleted = true`.
- **`src/components/StoreOnboardingModal.tsx`**:
  - Full-screen onboarding overlay shown when `!storeSetupCompleted`:
    - **Card A ("Start My Real Store")**: Prompts for Shop Name, Owner Name, Contact Phone, and optional UPI ID. Upon submit, initializes empty state with clean ₹0 balances and enters live store mode.
    - **Card B ("Explore with Sample Demo Data")**: Seeds sample Kirana store dataset, sets `isDemoMode = true`, and opens the dashboard with sample accounts.
- **`src/components/DemoModeBanner.tsx`**:
  - Sticky top banner displayed across Dashboard when `isDemoMode === true`:
    - Soft amber styling (`#FFFBEB`, `#FCD34D`), text: "Demo Mode Active • Sample data loaded".
    - Action button: `[Start Real Store]`.
    - Triggers confirmation dialog: "Ready to manage your real business? This will permanently wipe all sample customers, mock inventory, and test transactions. Your shop profile details will be kept."
- **`src/components/SettingsScreen.tsx`**:
  - In Section D (Maintenance), provide distinct actions:
    1. **"Wipe All Test Records & Start Fresh"**: Preserves business profile, wipes mock records, switches off demo mode.
    2. **"Complete Factory Reset"**: Requires typing "RESET" to wipe all data, keys, and reset setup flag.

### Module 4: Flutter / Android Codebase Synchronization
- Update `src/services/flutterCodebase.ts` to include:
  - `lib/ui/supplier/supplier_card_item.dart` (2-tier executive card with full vendor identity).
  - `lib/ui/common/export_format_selection_sheet.dart` (PDF vs CSV universal bottom sheet).
  - `lib/services/csv_export_service.dart` (100% offline RFC 4180 CSV engine saving via `path_provider`).
  - `lib/ui/onboarding/store_onboarding_screen.dart` (Dual-path onboarding setup).
  - `lib/ui/common/demo_mode_banner.dart` (Sticky demo notification with one-tap wipe).
  - `lib/data/mock_data_seeder.dart` (Isolated sample seeder).
  - `lib/data/database_helper.dart` additions (`clearAllStoreDataPreservingProfile()`, `factoryReset()`).

---

## Verification Plan
1. **Compilation & Linting**:
   - Run `lint_applet` and `compile_applet` to ensure zero TypeScript errors or broken imports.
2. **Supplier Card Identity Verification**:
   - Confirm Supplier list cards explicitly show vendor name (e.g. "National Flour Mill"), phone, category, balance, debt %, WhatsApp, and Passbook without clipping.
3. **Analytics Tab Verification**:
   - Switch between "Suppliers" and "Analytics" segmented pills.
   - Verify Recharts category donut and expenditure trend line chart render correctly side-by-side on desktop and stacked on mobile.
4. **Universal Export & CSV Engine**:
   - Click "Export Statement" on both Customer and Supplier screens.
   - Verify "Choose Export Format" modal renders with PDF and CSV cards.
   - Test CSV download: confirm clean columns and correct filename.
5. **Onboarding & Demo Mode Flow**:
   - Verify first-run onboarding screen allows choosing "Start My Real Store" with initial form or "Explore with Sample Demo Data".
   - Verify sticky DemoModeBanner appears in demo mode and cleanly wipes mock data on tap.
   - Verify Settings provides both "Wipe Test Records" and "Factory Reset".
