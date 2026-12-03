#!/usr/bin/env python3
"""Generate the editable financial model workbook from the private assumptions.

    python3 internal/finance/build_workbook.py
    → internal/finance/sun-peaks-financial-model.xlsx

Every calculated cell is an Excel formula driven by the yellow input cells on the
'Assumptions' sheet, so the workbook stays live after you edit it. Formulas mirror
sunpeaks/pricing-engine.js (tests/workbook.test.mjs checks they agree).
"""
import json, os, subprocess
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.utils import get_column_letter
from openpyxl.formatting.rule import CellIsRule, FormulaRule

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
A = json.load(open(os.path.join(ROOT, "internal/pricing/assumptions.json")))
SUP = json.load(open(os.path.join(ROOT, "internal/suppliers/suppliers.json")))
CMP = json.loads(subprocess.check_output(["node", "-e", "process.stdout.write(JSON.stringify(require('./sunpeaks/comparison-data.js')))"], cwd=ROOT))
OUT = os.path.join(ROOT, "internal/finance/sun-peaks-financial-model.xlsx")

FOREST = "1D3A2B"
INPUT_FILL = PatternFill("solid", fgColor="FFF6D8")
HEAD_FILL = PatternFill("solid", fgColor=FOREST)
SUB_FILL = PatternFill("solid", fgColor="E3EBE5")
BLUE = Font(color="1F4E99", bold=True)
WHITE_B = Font(color="FFFFFF", bold=True)
BOLD = Font(bold=True)
TITLE = Font(bold=True, size=14, color=FOREST)
MUTED = Font(italic=True, color="666666", size=9)
THIN = Border(bottom=Side(style="thin", color="DDDDDD"))
CUR = '"$"#,##0.00'
CUR0 = '"$"#,##0'
PCT = "0.0%"

wb = Workbook()

def name(n, ref):
    wb.defined_names[n] = DefinedName(n, attr_text=ref)

def header(ws, row, labels, widths=None):
    for i, l in enumerate(labels, 1):
        c = ws.cell(row=row, column=i, value=l)
        c.font = WHITE_B; c.fill = HEAD_FILL; c.alignment = Alignment(wrap_text=True, vertical="center")
    if widths:
        for i, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(i)].width = w

# ------------------------------------------------------------------ README
ws = wb.active; ws.title = "README"
rows = [
    ("Sun Peaks Family Mountain Escape — financial model", TITLE),
    ("PRIVATE. Preliminary planning estimates — NOT supplier quotes or final selling prices.", BOLD),
    ("", None),
    ("How to use", BOLD),
    ("1. Edit only the yellow input cells on 'Assumptions' (blue numbers). Everything else is formulas.", None),
    ("2. 'Model' shows the planned trip, required price for the target gross margin and the PASS/FAIL margin check.", None),
    ("3. 'Scenarios' compares 20–40 participants; 'Participants' finds break-even and the minimum for the target.", None),
    ("4. 'Sensitivity' stress-tests accommodation and charter costs; 'Family pricing' checks each family size.", None),
    ("5. Keep internal/pricing/assumptions.json in sync — it drives the website (npm run build:pricing).", None),
    ("", None),
    ("Definitions", BOLD),
    ("Gross margin = (revenue − total trip costs) ÷ revenue.   Markup = (revenue − total trip costs) ÷ total trip costs.", None),
    ("Required revenue for target margin m and card-fee rate f (share of revenue) = non-fee costs ÷ (1 − m − f).", None),
    ("Revenue EXCLUDES GST/sales taxes collected for government. Tax treatment to be confirmed with an accountant.", None),
    ("Charm price = smallest price of the form k × rounding increment − offset that is ≥ the required price (e.g. $789.58 → $799).", None),
    ("", None),
    ("Rule: never publish a price whose margin check says FAIL. Raise price, add participants, cut costs, change rooming, or restructure.", BOLD),
]
for i, (t, f) in enumerate(rows, 1):
    c = ws.cell(row=i, column=1, value=t)
    if f: c.font = f
ws.column_dimensions["A"].width = 130

# ------------------------------------------------------------- Assumptions
ws = wb.create_sheet("Assumptions")
ws["A1"] = "Assumptions (edit yellow cells)"; ws["A1"].font = TITLE
ws["A2"] = f"Loaded from internal/pricing/assumptions.json version {A['version']}"; ws["A2"].font = MUTED
header(ws, 3, ["Assumption", "Value", "Unit", "Status / note"], [46, 16, 22, 90])
fixed = {c["id"]: c for c in A["fixedCosts"]}
var_pp = sum(c["amount"] for c in A.get("variableCostsPerParticipant", []))
inputs = [
    ("TargetMargin", "Target gross margin", A["targetGrossMargin"], "%", "Non-negotiable minimum", PCT),
    ("NightlyRate", "Accommodation rate per unit per night", A["accommodation"]["nightlyRatePerUnit"], "CAD", "Estimate — confirm with property (taxes/fees inside?)", CUR),
    ("Nights", "Nights", A["accommodation"]["nights"], "nights", "", "0"),
    ("UnitCapacity", "Max people per unit", A["accommodation"]["unitCapacity"], "people", "PLANNING ASSUMPTION — confirm with property", "0"),
    ("StaffUnits", "Extra units for staff/coordinator", A["accommodation"].get("staffUnits", 0), "units", "Coordinator lodging not yet costed — confirm", "0"),
    ("Charter", "Return charter allowance", A["transport"]["charterAllowance"], "CAD", "Allowance until written quote received", CUR),
    ("CharterStress", "Charter stress-test amount", A["transport"]["stressTestAllowance"], "CAD", "Stress test", CUR),
    ("CoachSeats", "Coach passenger seats", A["transport"]["coachSeats"], "seats", "Minimum 36", "0"),
    ("Staff", "Staff travelling (non-paying)", A["group"]["staff"], "people", "Dedicated trip coordinator", "0"),
    ("AdminCost", fixed["admin"]["label"], fixed["admin"]["amount"], "CAD", fixed["admin"]["status"], CUR),
    ("RiskCost", fixed["risk"]["label"], fixed["risk"]["amount"], "CAD", fixed["risk"]["status"], CUR),
    ("VarPP", "Other variable cost per participant", var_pp, "CAD/person", "e.g. activity materials per person", CUR),
    ("FeeRate", "Payment fees (% of revenue) if not in allowance", A.get("paymentFeeRate", 0), "%", "0 = fees inside the risk allowance", PCT),
    ("AnchorPrice", "Anchor price per participant (blank = auto)", A["pricing"]["anchorPricePerParticipant"], "CAD", "Proposed public anchor", CUR),
    ("RoundInc", "Charm rounding increment", A["pricing"]["rounding"]["increment"], "CAD", "", "0"),
    ("RoundOff", "Charm rounding offset", A["pricing"]["rounding"]["offset"], "CAD", "", "0"),
    ("StdMin", "Standard party size — min", A["pricing"]["standardPartySize"]["min"], "people", "Smaller families get a unit supplement", "0"),
    ("StdMax", "Standard party size — max", A["pricing"]["standardPartySize"]["max"], "people", "", "0"),
    ("GSTRate", "GST rate (information only — not revenue)", A["taxes"]["gstRate"], "%", "Tax treatment NOT confirmed", PCT),
]
r = 4
for key, label, val, unit, note, fmt in inputs:
    ws.cell(row=r, column=1, value=label)
    c = ws.cell(row=r, column=2, value=val); c.font = BLUE; c.fill = INPUT_FILL; c.number_format = fmt
    ws.cell(row=r, column=3, value=unit); ws.cell(row=r, column=4, value=note).font = MUTED
    name(key, f"Assumptions!$B${r}")
    r += 1

r += 1
ws.cell(row=r, column=1, value="Planned family mix (paying participants)").font = BOLD; r += 1
header(ws, r, ["Family type", "Count", "Adults", "Children", "Size", "Units each", "Participants", "Units"])
ws.column_dimensions["E"].width = 10; ws.column_dimensions["F"].width = 12; ws.column_dimensions["G"].width = 14; ws.column_dimensions["H"].width = 10
mix_start = r + 1
fams = A["group"]["plannedFamilies"] + [{"count": 0, "adults": 0, "children": 0}] * 2
for i, f in enumerate(fams):
    rr = mix_start + i
    ws.cell(row=rr, column=1, value=f"Family type {i+1}")
    for col, v in ((2, f["count"]), (3, f["adults"]), (4, f["children"])):
        c = ws.cell(row=rr, column=col, value=v); c.font = BLUE; c.fill = INPUT_FILL
    ws.cell(row=rr, column=5, value=f"=C{rr}+D{rr}")
    ws.cell(row=rr, column=6, value=f'=IF(E{rr}>0,CEILING(E{rr}/UnitCapacity,1),0)')
    ws.cell(row=rr, column=7, value=f"=B{rr}*E{rr}")
    ws.cell(row=rr, column=8, value=f"=B{rr}*F{rr}")
mix_end = mix_start + len(fams) - 1
tot = mix_end + 1
ws.cell(row=tot, column=1, value="Total").font = BOLD
ws.cell(row=tot, column=3, value=f"=SUMPRODUCT(B{mix_start}:B{mix_end},C{mix_start}:C{mix_end})").font = BOLD
ws.cell(row=tot, column=4, value=f"=SUMPRODUCT(B{mix_start}:B{mix_end},D{mix_start}:D{mix_end})").font = BOLD
ws.cell(row=tot, column=7, value=f"=SUM(G{mix_start}:G{mix_end})").font = BOLD
ws.cell(row=tot, column=8, value=f"=SUM(H{mix_start}:H{mix_end})").font = BOLD
name("Participants", f"Assumptions!$G${tot}")
name("PlannedUnits", f"Assumptions!$H${tot}")
name("PlannedAdults", f"Assumptions!$C${tot}")
name("PlannedChildren", f"Assumptions!$D${tot}")
ws.freeze_panes = "A4"

# ------------------------------------------------------------------- Model
ws = wb.create_sheet("Model")
ws["A1"] = "Planned trip model"; ws["A1"].font = TITLE
header(ws, 3, ["Line", "Value", "Formula / note"], [52, 18, 90])
model = [
    ("Paying participants", "=Participants", "From planned family mix", "0"),
    ("  of which adults", "=PlannedAdults", "", "0"),
    ("  of which children", "=PlannedChildren", "", "0"),
    ("Accommodation units (families)", "=PlannedUnits", "Each family in its own unit (step cost when a family exceeds unit capacity)", "0"),
    ("Average people per unit", "=Participants/PlannedUnits", "", "0.00"),
    ("Cost per unit for the stay", "=NightlyRate*Nights", "Rate × nights", CUR),
    ("Accommodation", "=(PlannedUnits+StaffUnits)*NightlyRate*Nights", "(units + staff units) × rate × nights", CUR),
    ("Return charter", "=Charter", "Allowance", CUR),
    ("Administration and activity materials", "=AdminCost", "", CUR),
    ("Insurance, permits, payment fees and contingency", "=RiskCost", "", CUR),
    ("Other variable costs", "=VarPP*Participants", "", CUR),
    ("Total costs before % fees", "=SUM(B10:B14)", "", CUR),
    ("Required revenue for target margin", "=B15/(1-TargetMargin-FeeRate)", "Costs ÷ (1 − margin − fee rate)", CUR),
    ("Required price per participant", "=B16/Participants", "", CUR),
    ("Lowest charm price meeting target", "=CEILING(ROUNDUP(B17,2)+RoundOff,RoundInc)-RoundOff", "", CUR0),
    ("Price used per participant", '=IF(ISNUMBER(AnchorPrice),AnchorPrice,B18)', "Anchor if set, else charm price", CUR0),
    ("Revenue (excl. GST)", "=B19*Participants", "", CUR),
    ("Payment fees (% of revenue)", "=FeeRate*B20", "", CUR),
    ("Total trip costs", "=B15+B21", "", CUR),
    ("Gross contribution", "=B20-B22", "", CUR),
    ("Gross margin", "=B23/B20", "Contribution ÷ revenue", PCT),
    ("Markup (for reference — not margin)", "=B23/B22", "Contribution ÷ costs", PCT),
    ("MARGIN CHECK", '=IF(AND(B24>=TargetMargin-0.000001,B19>=B17-0.000001),"PASS","FAIL — do not publish this price")', "", "@"),
    ("Reference family (2 adults + 2 children)", "=4*B19", "", CUR0),
    ("", None, "", None),
    ("Occupancy dependency", None, "", None),
    ("Max units affordable at target margin", "=FLOOR((B20*(1-TargetMargin-FeeRate)-(B15-B10+StaffUnits*B9))/B9,1)", "", "0"),
    ("Minimum average people per unit for target", "=Participants/B30", "", "0.00"),
    ("Units if every family were four people", "=CEILING(Participants/4,1)", "", "0"),
    ("Gross margin if every family were four", "=(B20-((B32+StaffUnits)*B9+B15-B10)-B21)/B20", "", PCT),
    ("", None, "", None),
    ("Capacity & stress tests", None, "", None),
    ("Coach seats needed (participants + staff)", "=Participants+Staff", "", "0"),
    ("Coach seats OK?", '=IF(CoachSeats>=B36,"OK","TOO SMALL — get larger coach quote")', "", "@"),
    ("Gross margin with charter stress test", "=(B20-(B15-Charter+CharterStress)-B21)/B20", "", PCT),
    ("Charm price needed with charter stress test", "=CEILING(ROUNDUP((B15-Charter+CharterStress)/(1-TargetMargin-FeeRate)/Participants,2)+RoundOff,RoundInc)-RoundOff", "", CUR0),
    ("Gross margin with accommodation +10%", "=(B20-(B15+0.1*B10)-B21)/B20", "", PCT),
    ("", None, "", None),
    ("Break-even participants (margin ≥ 0)", "=MIN(Participants!K3:K102)", "From 'Participants' sheet", "0"),
    ("Minimum participants for target margin", "=MIN(Participants!L3:L102)", "From 'Participants' sheet", "0"),
]
for i, (label, f, note, fmt) in enumerate(model):
    rr = 4 + i
    a = ws.cell(row=rr, column=1, value=label)
    if f is None and label:
        a.font = BOLD; a.fill = SUB_FILL; ws.cell(row=rr, column=2).fill = SUB_FILL; ws.cell(row=rr, column=3).fill = SUB_FILL
        continue
    if f:
        c = ws.cell(row=rr, column=2, value=f); c.number_format = fmt
    ws.cell(row=rr, column=3, value=note).font = MUTED
for rr in (19, 24, 27):
    ws.cell(row=rr, column=1).font = BOLD; ws.cell(row=rr, column=2).font = BOLD
ws.conditional_formatting.add("B27", FormulaRule(formula=['LEFT(B27,4)="FAIL"'], fill=PatternFill("solid", fgColor="F8D7DA"), font=Font(color="9C0006", bold=True)))
ws.conditional_formatting.add("B27", FormulaRule(formula=['B27="PASS"'], fill=PatternFill("solid", fgColor="D4EDDA"), font=Font(color="155724", bold=True)))
for k, ref in (("PriceUsed", "$B$19"), ("Revenue", "$B$20"), ("NonFeeCosts", "$B$15"), ("UnitStayCost", "$B$9"), ("PlannedAccom", "$B$10")):
    name(k, f"Model!{ref}")

# --------------------------------------------------------------- Scenarios
ws = wb.create_sheet("Scenarios")
ws["A1"] = "Participant scenarios (units scale with planned average occupancy; revenue at the price used)"; ws["A1"].font = TITLE
cols = ["Participants", "Units", "Accommodation", "Charter", "Fixed", "Variable", "Costs before fees", "Revenue", "Fees", "Total costs",
        "Gross contribution", "Gross margin", "Markup", "Required price / participant", "Charm price", "Meets target?", "Coach seats OK?"]
header(ws, 3, cols, [13, 8, 15, 12, 11, 11, 15, 13, 10, 13, 14, 12, 10, 16, 12, 13, 14])
for i, P in enumerate(A.get("scenarioParticipants", [20, 25, 30, 35, 40])):
    rr = 4 + i
    c = ws.cell(row=rr, column=1, value=P); c.font = BLUE; c.fill = INPUT_FILL
    f = {
        2: f"=CEILING(ROUND(A{rr}/(Participants/PlannedUnits),6),1)",
        3: f"=(B{rr}+StaffUnits)*NightlyRate*Nights",
        4: "=Charter", 5: "=AdminCost+RiskCost", 6: f"=VarPP*A{rr}",
        7: f"=SUM(C{rr}:F{rr})", 8: f"=Revenue/Participants*A{rr}", 9: f"=FeeRate*H{rr}",
        10: f"=G{rr}+I{rr}", 11: f"=H{rr}-J{rr}", 12: f"=K{rr}/H{rr}", 13: f"=K{rr}/J{rr}",
        14: f"=G{rr}/(1-TargetMargin-FeeRate)/A{rr}",
        15: f"=CEILING(ROUNDUP(N{rr},2)+RoundOff,RoundInc)-RoundOff",
        16: f'=IF(L{rr}>=TargetMargin-0.000001,"YES","NO")',
        17: f'=IF(CoachSeats>=A{rr}+Staff,"OK","TOO SMALL")',
    }
    for col, formula in f.items():
        c = ws.cell(row=rr, column=col, value=formula)
        c.number_format = {12: PCT, 13: PCT, 2: "0", 15: CUR0}.get(col, CUR if col not in (16, 17) else "@")
last = 3 + len(A.get("scenarioParticipants", []))
ws.conditional_formatting.add(f"P4:Q{last}", CellIsRule(operator="notEqual", formula=['"YES"'], fill=PatternFill("solid", fgColor="F8D7DA")))
ws.conditional_formatting.add(f"P4:Q{last}", CellIsRule(operator="equal", formula=['"OK"'], fill=PatternFill("solid", fgColor="FFFFFF")))
ws.freeze_panes = "B4"

# ------------------------------------------------------------ Participants
ws = wb.create_sheet("Participants")
ws["A1"] = "Participant sweep 1–100 (feeds break-even and minimum-for-target on 'Model')"; ws["A1"].font = TITLE
header(ws, 2, ["Participants", "Units", "Costs before fees", "Revenue", "Fees", "Total costs", "Contribution", "Gross margin", "", "",
               "Break-even flag", "Target flag"], [13, 8, 16, 13, 10, 13, 13, 12, 3, 3, 14, 12])
for P in range(1, 101):
    rr = 2 + P
    ws.cell(row=rr, column=1, value=P)
    ws.cell(row=rr, column=2, value=f"=CEILING(ROUND(A{rr}/(Participants/PlannedUnits),6),1)")
    ws.cell(row=rr, column=3, value=f"=(B{rr}+StaffUnits)*NightlyRate*Nights+Charter+AdminCost+RiskCost+VarPP*A{rr}").number_format = CUR
    ws.cell(row=rr, column=4, value=f"=Revenue/Participants*A{rr}").number_format = CUR
    ws.cell(row=rr, column=5, value=f"=FeeRate*D{rr}").number_format = CUR
    ws.cell(row=rr, column=6, value=f"=C{rr}+E{rr}").number_format = CUR
    ws.cell(row=rr, column=7, value=f"=D{rr}-F{rr}").number_format = CUR
    ws.cell(row=rr, column=8, value=f"=G{rr}/D{rr}").number_format = PCT
    ws.cell(row=rr, column=11, value=f'=IF(H{rr}>=0,A{rr},"")')
    ws.cell(row=rr, column=12, value=f'=IF(H{rr}>=TargetMargin-0.000001,A{rr},"")')
ws.freeze_panes = "A3"

# ------------------------------------------------------------- Sensitivity
ws = wb.create_sheet("Sensitivity")
ws["A1"] = "Sensitivity — planned group, price used per participant"; ws["A1"].font = TITLE
nr = A["sensitivity"]["nightlyRates"]; cc = A["sensitivity"]["charterCosts"]
def grid(top, title, cell_formula, fmt):
    ws.cell(row=top, column=1, value=title).font = BOLD
    ws.cell(row=top + 1, column=1, value="Nightly rate ↓ / Charter →").font = WHITE_B
    ws.cell(row=top + 1, column=1).fill = HEAD_FILL
    for j, v in enumerate(cc):
        c = ws.cell(row=top + 1, column=2 + j, value=v); c.font = BLUE; c.fill = INPUT_FILL; c.number_format = CUR0
    for i, v in enumerate(nr):
        rr = top + 2 + i
        c = ws.cell(row=rr, column=1, value=v); c.font = BLUE; c.fill = INPUT_FILL; c.number_format = CUR0
        for j in range(len(cc)):
            col = get_column_letter(2 + j)
            costs = f"((PlannedUnits+StaffUnits)*$A{rr}*Nights+{col}${top+1}+AdminCost+RiskCost+VarPP*Participants)"
            ws.cell(row=rr, column=2 + j, value=cell_formula(costs)).number_format = fmt
    return top + 2, top + 1 + len(nr)
s1, e1 = grid(3, "Gross margin at the price used", lambda costs: f"=(Revenue-{costs}-FeeRate*Revenue)/Revenue", PCT)
endcol = get_column_letter(1 + len(cc))
ws.conditional_formatting.add(f"B{s1}:{endcol}{e1}", CellIsRule(operator="lessThan", formula=["TargetMargin-0.000001"], fill=PatternFill("solid", fgColor="F8D7DA")))
ws.conditional_formatting.add(f"B{s1}:{endcol}{e1}", CellIsRule(operator="greaterThanOrEqual", formula=["TargetMargin-0.000001"], fill=PatternFill("solid", fgColor="D4EDDA")))
s2, e2 = grid(e1 + 3, "Charm price per participant needed for the target margin",
              lambda costs: f"=CEILING(ROUNDUP({costs}/(1-TargetMargin-FeeRate)/Participants,2)+RoundOff,RoundInc)-RoundOff", CUR0)
ws.column_dimensions["A"].width = 26
for j in range(len(cc)): ws.column_dimensions[get_column_letter(2 + j)].width = 13

# ---------------------------------------------------------- Family pricing
ws = wb.create_sheet("Family pricing")
ws["A1"] = "Family-level check (all members at the per-participant price; shared costs spread over planned participants)"; ws["A1"].font = TITLE
header(ws, 3, ["Family size", "Units", "Allocated cost", "Floor at target", "Standard band?", "Minimum (charm)", "Price", "Price / person", "Family margin", "Meets target alone?"],
       [12, 8, 15, 15, 14, 15, 12, 14, 13, 18])
shared = "((NonFeeCosts-PlannedAccom+StaffUnits*UnitStayCost)/Participants)"
for size in range(1, A["pricing"]["maxAdults"] + A["pricing"]["maxChildren"] + 1):
    rr = 3 + size
    ws.cell(row=rr, column=1, value=size)
    ws.cell(row=rr, column=2, value=f"=CEILING(A{rr}/UnitCapacity,1)")
    ws.cell(row=rr, column=3, value=f"=B{rr}*UnitStayCost+A{rr}*{shared}").number_format = CUR
    ws.cell(row=rr, column=4, value=f"=C{rr}/(1-TargetMargin-FeeRate)").number_format = CUR
    ws.cell(row=rr, column=5, value=f'=IF(AND(A{rr}>=StdMin,A{rr}<=StdMax,B{rr}=1),"YES","no — supplement")')
    ws.cell(row=rr, column=6, value=f'=IF(E{rr}="YES","",CEILING(ROUNDUP(D{rr},2)+RoundOff,RoundInc)-RoundOff)').number_format = CUR0
    ws.cell(row=rr, column=7, value=f'=IF(E{rr}="YES",A{rr}*PriceUsed,MAX(A{rr}*PriceUsed,F{rr}))').number_format = CUR0
    ws.cell(row=rr, column=8, value=f"=G{rr}/A{rr}").number_format = CUR
    ws.cell(row=rr, column=9, value=f"=(G{rr}-C{rr}-FeeRate*G{rr})/G{rr}").number_format = PCT
    ws.cell(row=rr, column=10, value=f'=IF(I{rr}>=TargetMargin-0.000001,"YES","NO — relies on group mix")')
ws.cell(row=4 + 12 + 1, column=1, value="Standard-band families (4–6) pay the per-participant price; the trip-level margin relies on the planned average occupancy (see Model → Occupancy dependency).").font = MUTED

# ----------------------------------------------------------- Supplier log
ws = wb.create_sheet("Supplier log")
ws["A1"] = "Supplier research log (from internal/suppliers/suppliers.json)"; ws["A1"].font = TITLE
cols = ["Category", "Supplier", "Service", "Amount", "Amount type", "Seats", "Scope", "Exclusions", "Date recorded", "Source", "Status", "Suitability", "Next action"]
header(ws, 3, cols, [13, 30, 30, 11, 30, 7, 45, 40, 13, 38, 30, 34, 50])
for i, e in enumerate(SUP["entries"]):
    rr = 4 + i
    vals = [e["category"], e["supplier"], e["service"], e["amount"], e["amountType"], e["seats"], e["scope"], e["exclusions"], e["dateRecorded"], e["source"], e["status"], e["suitability"], e["nextAction"]]
    for j, v in enumerate(vals, 1):
        c = ws.cell(row=rr, column=j, value=v); c.alignment = Alignment(wrap_text=True, vertical="top")
        if j == 4 and v is not None: c.number_format = CUR0
rr = 5 + len(SUP["entries"])
ws.cell(row=rr, column=1, value="Charter requirements checklist").font = BOLD
for k, req in enumerate(SUP["requirements"]["charter"]):
    ws.cell(row=rr + 1 + k, column=1, value="☐"); ws.cell(row=rr + 1 + k, column=2, value=req)

# ------------------------------------------------------ Lift ticket refs
ws = wb.create_sheet("Lift ticket reference")
ws["A1"] = f"Official published lift-ticket prices (checked {CMP['checkedOn']}; CAD before tax; re-verify before publishing)"; ws["A1"].font = TITLE
header(ws, 3, ["Mountain", "Product", "Ticket type", "Adult", "Child", "Child ages", "Notes", "Source"], [20, 40, 13, 10, 10, 10, 70, 60])
rr = 4
for m in CMP["mountains"]:
    if not m["tickets"]:
        ws.append([m["name"], "Not verified — check current resort pricing", "", None, None, "", "", m["pricingUrl"]]); rr += 1
    for t in m["tickets"]:
        ws.append([m["name"], t["product"], t["type"], t["adult"], t["child"], t["childAges"], t["note"], t["source"]])
        ws.cell(row=rr, column=4).number_format = CUR; ws.cell(row=rr, column=5).number_format = CUR; rr += 1
    if not m.get("dayTicketVerified") and m["tickets"]:
        ws.append([m["name"], "Single-day ticket: not verified — check current resort pricing", "single-day", None, None, "", "", m["pricingUrl"]]); rr += 1
for row in ws.iter_rows(min_row=4):
    for c in row: c.alignment = Alignment(wrap_text=True, vertical="top")

wb.move_sheet("Model", offset=2 - wb.sheetnames.index("Model"))
wb.active = wb.sheetnames.index("Model")
wb.calculation.fullCalcOnLoad = True
wb.save(OUT)
print("Wrote", os.path.relpath(OUT, ROOT))
