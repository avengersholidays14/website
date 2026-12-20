import {
  ArrowLeft,
  BadgeCheck,
  Ban,
  CheckCircle2,
  Download,
  FileText,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { CellStack, DataTable } from '../../components/admin/DataTable'
import BillPreview from '../../components/admin/BillPreview'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import FormInput from '../../components/ui/FormInput'
import Modal from '../../components/ui/Modal'
import SearchInput from '../../components/ui/SearchInput'
import SelectInput from '../../components/ui/SelectInput'
import TextArea from '../../components/ui/TextArea'
import ToggleSwitch from '../../components/ui/ToggleSwitch'
import { useEscapeKey } from '../../hooks'
import { useAdminAuth } from '../../context/AdminAuthContext'
import { useToast } from '../../context/AdminToastContext'
import {
  GST_RATE,
  GST_TYPES,
  GST_TYPE_INTER,
  GST_TYPE_INTRA,
  billGstPayload,
  deriveBillTotals,
  formatGstRate,
} from '../../data/bills'
import { useCompanyProfile } from '../../firebase/collections/company'
import { BILL_STATUSES, PAYMENT_MODES } from '../../data/constants'
import {
  advanceBillStatus,
  billNumberOf,
  createBill,
  deleteBill as deleteBillDoc,
  nextBillNumber,
  saveDraftBill,
  useBills,
  voidBill,
} from '../../firebase/collections/bills'
import { useTrips } from '../../firebase/collections/trips'
import { formatCurrency, formatCurrencyPrecise, formatDate } from '../../utils/format'

export default function AdminBills() {
  const toast = useToast()
  const { user, readOnly: testerReadOnly } = useAdminAuth()
  const { rows, loading, error, reload } = useBills()
  const { rows: trips } = useTrips()
  const { gstin: companyGstin } = useCompanyProfile()

  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All')
  const [previewing, setPreviewing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [voiding, setVoiding] = useState(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidSaving, setVoidSaving] = useState(false)
  const [generatorOpen, setGeneratorOpen] = useState(false)
  const [editingBill, setEditingBill] = useState(null)
  const [saving, setSaving] = useState(false)

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase()
    return rows.filter((bill) => {
      const matchesStatus = status === 'All' || bill.status === status
      const matchesTerm =
        !term ||
        [billNumberOf(bill), bill.customerName, bill.tripId, bill.destination]
          .join(' ')
          .toLowerCase()
          .includes(term)
      return matchesStatus && matchesTerm
    })
  }, [rows, query, status])

  /** Display-only preview; the real number is reserved atomically on save. */
  const nextBillId = () => nextBillNumber(rows)

  /**
   * Persist the snapshot payload. New bills get an atomically allocated number
   * (`createBill`); edits are only accepted while the record is still Draft.
   */
  const issueBill = async (bill) => {
    const editing = Boolean(editingBill)
    setSaving(true)
    try {
      let saved
      if (editing) {
        const humanNumber = String(bill.billNumber ?? bill.id)
        await saveDraftBill({ ...bill, billNumber: humanNumber })
        saved = { id: editing.id, billNumber: humanNumber }
      } else {
        saved = await createBill(bill)
      }
      setGeneratorOpen(false)
      setEditingBill(null)
      // Preview immediately with the saved shape (doc id + billNumber field),
      // so later status actions match the live rows.
      setPreviewing({ ...bill, id: saved.id, billNumber: saved.billNumber })
      toast(`Bill ${saved.billNumber} ${editing ? 'updated' : 'generated'}`)
      return saved
    } catch (err) {
      toast(err.message ?? 'Could not save the bill', 'error')
      return false
    } finally {
      setSaving(false)
    }
  }

  const openGenerator = () => {
    setEditingBill(null)
    setGeneratorOpen(true)
  }

  const closeGenerator = () => {
    setGeneratorOpen(false)
    setEditingBill(null)
  }

  const openDraftEditor = (bill) => {
    if (testerReadOnly || bill.status !== 'Draft') return
    setEditingBill(bill)
    setGeneratorOpen(true)
  }

  /** Explicit forward transition: Draft → Issued, then Issued → Paid. */
  const advanceStatus = async (bill, nextStatus) => {
    if (testerReadOnly) return
    try {
      await advanceBillStatus(bill.id, nextStatus)
      toast(`${billNumberOf(bill)} marked ${nextStatus}`, 'info')
      if (previewing?.id === bill.id) setPreviewing({ ...previewing, status: nextStatus })
    } catch (err) {
      toast(err.message ?? 'Could not update the status', 'error')
    }
  }

  const openVoid = (bill) => {
    if (testerReadOnly) return
    setVoiding(bill)
    setVoidReason('')
  }

  const confirmVoid = async () => {
    if (!voiding || voidSaving) return
    setVoidSaving(true)
    try {
      await voidBill(voiding.id, voidReason, user)
      toast(`${billNumberOf(voiding)} voided`, 'info')
      if (previewing?.id === voiding.id) {
        setPreviewing({ ...previewing, status: 'Cancelled', voidReason: voidReason.trim() })
      }
      setVoiding(null)
      setVoidReason('')
    } catch (err) {
      toast(err.message ?? 'Could not void the bill', 'error')
    } finally {
      setVoidSaving(false)
    }
  }

  const removeBill = async () => {
    const target = deleting
    if (testerReadOnly) return
    try {
      await deleteBillDoc(target.id)
      toast(`Bill ${billNumberOf(target)} deleted`, 'info')
    } catch (err) {
      toast(err.message ?? 'Could not delete the bill', 'error')
    } finally {
      setDeleting(null)
    }
  }

  const hasFilters = query.trim() !== '' || status !== 'All'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-navy-500">
          <span className="font-extrabold text-navy-900">{visible.length}</span> of {rows.length}{' '}
          bills
        </p>
        {!testerReadOnly && (
          <Button variant="primary" size="sm" icon={Plus} onClick={openGenerator}>
            Generate Bill
          </Button>
        )}
      </div>

      <div className="rounded-3xl bg-white p-4 shadow-card sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[1fr_14rem]">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search by bill no, customer or trip…"
            label="Search bills"
          />
          <select
            id="bill-status"
            aria-label="Filter by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-12 cursor-pointer rounded-full border border-sand-300 bg-white px-4 text-sm font-semibold text-navy-900 focus:border-navy-500 focus:outline-none"
          >
            <option value="All">All statuses</option>
            {BILL_STATUSES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        minWidth={980}
        columns={[
          {
            key: 'id',
            header: 'Bill no.',
            minWidth: 160,
            emphasis: true,
            render: (bill) => (
              <span className="font-mono text-xs font-bold whitespace-nowrap text-navy-900">
                {billNumberOf(bill)}
              </span>
            ),
          },
          { key: 'date', header: 'Issued', render: (bill) => formatDate(bill.date) },
          {
            key: 'customerName',
            header: 'Customer / group',
            minWidth: 210,
            render: (bill) => (
              <CellStack
                primary={bill.customerName}
                secondary={<Badge tone="navy" size="xs">{bill.groupType}</Badge>}
              />
            ),
          },
          {
            key: 'tripId',
            header: 'Trip ref.',
            render: (bill) => (
              <span className="font-mono text-xs font-semibold">{bill.tripId}</span>
            ),
          },
          {
            key: 'destination',
            header: 'Destination · package',
            minWidth: 220,
            render: (bill) => (
              <CellStack primary={bill.destination} secondary={bill.packageName} />
            ),
          },
          {
            key: 'grandTotal',
            header: 'Grand total',
            align: 'right',
            render: (bill) => {
              const totals = deriveBillTotals(bill)
              return (
                <CellStack
                  primary={
                    <span className="font-bold whitespace-nowrap text-navy-900 tabular-nums">
                      {formatCurrency(totals.grandTotal)}
                    </span>
                  }
                  secondary={totals.balanceDue > 0 ? `${formatCurrency(totals.balanceDue)} due` : 'Settled'}
                />
              )
            },
          },
          {
            key: 'status',
            header: 'Status',
            align: 'center',
            render: (bill) => (
              <span className="inline-flex flex-col items-center gap-1">
                <Badge status={bill.status} dot />
                {bill.status === 'Cancelled' && bill.voidReason && (
                  <span
                    title={`Void reason: ${bill.voidReason}`}
                    className="max-w-28 truncate text-[0.625rem] font-semibold text-crimson-600"
                  >
                    {bill.voidReason}
                  </span>
                )}
              </span>
            ),
          },
          {
            key: 'actions',
            header: '',
            align: 'right',
            minWidth: 210,
            render: (bill) => (
              <span className="inline-flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewing(bill)}
                  aria-label={`Preview ${bill.id}`}
                  title="Preview & print"
                  className="grid size-9 cursor-pointer place-content-center rounded-xl text-navy-400 transition-colors hover:bg-sand-100 hover:text-navy-900"
                >
                  <FileText size={16} />
                </button>

                {!testerReadOnly && bill.status === 'Draft' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openDraftEditor(bill)}
                      aria-label={`Edit draft ${bill.id}`}
                      title="Edit draft"
                      className="grid size-9 cursor-pointer place-content-center rounded-xl text-navy-400 transition-colors hover:bg-sand-100 hover:text-navy-900"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => advanceStatus(bill, 'Issued')}
                      aria-label={`Issue ${bill.id}`}
                      title="Issue this bill"
                      className="grid size-9 cursor-pointer place-content-center rounded-xl text-emerald-600 transition-colors hover:bg-emerald-50"
                    >
                      <CheckCircle2 size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(bill)}
                      aria-label={`Delete ${bill.id}`}
                      title="Delete draft"
                      className="grid size-9 cursor-pointer place-content-center rounded-xl text-navy-400 transition-colors hover:bg-crimson-50 hover:text-crimson-600"
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}

                {!testerReadOnly && bill.status === 'Issued' && (
                  <>
                    <button
                      type="button"
                      onClick={() => advanceStatus(bill, 'Paid')}
                      aria-label={`Mark ${bill.id} paid`}
                      title="Mark as paid"
                      className="grid size-9 cursor-pointer place-content-center rounded-xl text-emerald-600 transition-colors hover:bg-emerald-50"
                    >
                      <BadgeCheck size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openVoid(bill)}
                      aria-label={`Void ${bill.id}`}
                      title="Void with reason"
                      className="grid size-9 cursor-pointer place-content-center rounded-xl text-crimson-600 transition-colors hover:bg-crimson-50"
                    >
                      <Ban size={16} />
                    </button>
                  </>
                )}

                {!testerReadOnly && bill.status === 'Paid' && (
                  <button
                    type="button"
                    onClick={() => openVoid(bill)}
                    aria-label={`Void ${bill.id}`}
                    title="Void with reason"
                    className="grid size-9 cursor-pointer place-content-center rounded-xl text-crimson-600 transition-colors hover:bg-crimson-50"
                  >
                    <Ban size={16} />
                  </button>
                )}
              </span>
            ),
          },
        ]}
        rows={visible}
        loading={loading}
        error={error}
        onRetry={reload}
        emptyIcon={FileText}
        emptyTitle={hasFilters ? 'No bills match those filters' : 'No bills issued yet'}
        emptyMessage={
          hasFilters
            ? 'Try a different search term or clear the filters.'
            : 'Generate a bill from any completed trip — its agreed price is snapshotted automatically.'
        }
        emptyAction={
          hasFilters ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setQuery('')
                setStatus('All')
              }}
            >
              Clear filters
            </Button>
          ) : null
        }
      />

      <BillGeneratorModal
        open={generatorOpen}
        onClose={closeGenerator}
        onIssue={issueBill}
        nextBillId={nextBillId}
        trips={trips}
        initial={editingBill}
        busy={saving}
        companyGstin={companyGstin}
      />

      <PrintOverlay bill={previewing} onClose={() => setPreviewing(null)} />

      <Modal
        open={Boolean(voiding)}
        onClose={() => {
          setVoiding(null)
          setVoidReason('')
        }}
        size="md"
        title={`Void ${voiding ? billNumberOf(voiding) : 'this bill'}?`}
        description="Voiding keeps the invoice and its GST snapshot permanently. The record is marked Cancelled with your name, the time and the reason below."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setVoiding(null)
                setVoidReason('')
              }}
              disabled={voidSaving}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={confirmVoid}
              loading={voidSaving}
              disabled={voidSaving || voidReason.trim().length < 4}
            >
              {voidSaving ? 'Voiding…' : 'Void invoice'}
            </Button>
          </>
        }
      >
        <TextArea
          id="void-reason"
          label="Reason for voiding"
          required
          value={voidReason}
          onChange={(event) => setVoidReason(event.target.value)}
          rows={4}
          maxLength={500}
          placeholder="e.g. Duplicate invoice raised against the same trip; replaced by AH/2026-27/0154."
          hint="At least 4 characters. This reason is stored on the invoice for audit."
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onCancel={() => setDeleting(null)}
        onConfirm={removeBill}
        title={`Delete draft bill ${deleting ? billNumberOf(deleting) : ''}?`}
        message="Only drafts can be deleted. Issued and paid invoices must be voided instead."
        detail="The underlying trip is not affected."
      />
    </div>
  )
}

const blankBillDraft = () => ({
  customerName: '',
  customerAddress: '',
  customerPhone: '',
  customerEmail: '',
  customerGstin: '',
  extraCharges: [],
  discount: 0,
  advancePaid: '',
  paymentMode: 'UPI',
  paymentRef: '',
  notes: '',
  snapshot: null,
  gstEnabled: false,
  gstType: GST_TYPE_INTRA,
})

/** Restore every editable field, including the GST snapshot, for draft edits. */
const billDraftFromBill = (bill) => ({
  customerName: bill.customerName ?? '',
  customerAddress: bill.customerAddress ?? '',
  customerPhone: bill.customerPhone ?? '',
  customerEmail: bill.customerEmail ?? '',
  customerGstin: bill.customerGstin ?? '',
  extraCharges: (bill.extraCharges ?? []).map((charge) => ({ ...charge })),
  discount: bill.discount ?? 0,
  advancePaid: bill.advancePaid ?? '',
  paymentMode: bill.paymentMode ?? 'UPI',
  paymentRef: bill.paymentRef ?? '',
  notes: bill.notes ?? '',
  snapshot: {
    travellers: bill.travellers,
    days: bill.days,
    pricePerPerson: bill.pricePerPerson,
  },
  gstEnabled: bill.gstEnabled === true,
  gstType: bill.gstType === GST_TYPE_INTER ? GST_TYPE_INTER : GST_TYPE_INTRA,
})

/**
 * Step-1 form for a fresh bill. The trip's own pricePerPerson is snapshotted —
 * never re-read from the packages collection — which keeps old invoices
 * correct forever. Trips come from the live Firestore ledger.
 *
 * GST is opt-in per bill. The switch is off by default. When enabled, the
 * company GSTIN is applied automatically from the configured Firestore company
 * profile and the rate is fixed at 18%; the admin only chooses
 * intra/inter-state and may add the customer's GSTIN.
 */
function BillGeneratorModal({
  open,
  onClose,
  onIssue,
  nextBillId,
  trips,
  initial = null,
  busy = false,
  companyGstin = '',
}) {
  const safeTrips = useMemo(() => (Array.isArray(trips) ? trips : []), [trips])
  const editing = Boolean(initial)
  const completedTrips = useMemo(
    () =>
      safeTrips
        .filter((trip) => trip.status === 'Completed')
        .sort((a, b) => String(b.date).localeCompare(String(a.date))),
    [safeTrips],
  )

  const [tripId, setTripId] = useState('')
  const [values, setValues] = useState(blankBillDraft)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (!open) return
    setErrors({})
    if (initial) {
      setTripId(initial.tripId ?? '')
      setValues(billDraftFromBill(initial))
    } else {
      setTripId('')
      setValues(blankBillDraft())
    }
  }, [open, initial])

  const set = (field) => (event) => {
    const { value } = event.target
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  /** Trip selection is explicit so opening an edit never re-rates its snapshot. */
  const handleTripChange = (event) => {
    const nextTripId = event.target.value
    setTripId(nextTripId)
    setErrors((current) => ({ ...current, trip: undefined }))

    if (initial && nextTripId === initial.tripId) {
      setValues((current) => ({
        ...current,
        customerName: initial.customerName ?? current.customerName,
        snapshot: {
          travellers: initial.travellers,
          days: initial.days,
          pricePerPerson: initial.pricePerPerson,
        },
      }))
      return
    }

    const nextTrip = safeTrips.find((item) => item.id === nextTripId)
    if (!nextTrip) return
    setValues((current) => ({
      ...current,
      customerName: nextTrip.customerName || current.customerName,
      snapshot: {
        travellers: nextTrip.travellers,
        days: nextTrip.days,
        pricePerPerson: nextTrip.pricePerPerson,
      },
    }))
  }

  const setGstEnabled = (enabled) => {
    setValues((current) => ({ ...current, gstEnabled: enabled }))
    setErrors((current) => ({
      ...current,
      gstType: undefined,
      customerGstin: undefined,
      companyGstin: undefined,
    }))
  }

  const liveTotals = useMemo(
    () =>
      deriveBillTotals({
        travellers: values.snapshot?.travellers,
        pricePerPerson: values.snapshot?.pricePerPerson,
        extraCharges: values.extraCharges,
        discount: values.discount,
        advancePaid: values.advancePaid,
        gstEnabled: values.gstEnabled,
        gstRate: GST_RATE,
        gstType: values.gstType,
      }),
    [
      values.snapshot,
      values.extraCharges,
      values.discount,
      values.advancePaid,
      values.gstEnabled,
      values.gstType,
    ],
  )

  const validateDraft = () => {
    const found = {}

    const discountRaw = String(values.discount ?? '').trim()
    const discount = Number(values.discount)
    if (discountRaw !== '' && (!Number.isFinite(discount) || discount < 0)) {
      found.discount = 'Discount cannot be negative'
    } else if (discount > liveTotals.grossAmount) {
      found.discount = `Discount cannot exceed ${formatCurrency(liveTotals.grossAmount)}`
    }

    const advanceRaw = String(values.advancePaid ?? '').trim()
    const advance = Number(values.advancePaid)
    if (advanceRaw !== '' && (!Number.isFinite(advance) || advance < 0)) {
      found.advancePaid = 'Advance cannot be negative'
    }

    if (values.gstEnabled) {
      if (!companyGstin) {
        found.companyGstin =
          'Company GSTIN is not configured. Add it in Company Settings before generating a GST invoice.'
      }
      if (!values.gstType) found.gstType = 'Choose the GST calculation type'
    }

    return found
  }

  const companyGstinMissing = values.gstEnabled && !companyGstin

  const handleIssue = async () => {
    if (busy) return
    const found = validateDraft()
    setErrors(found)
    if (Object.keys(found).length > 0) return

    const activeTrip = safeTrips.find((item) => item.id === tripId)
    const isInitialTrip =
      editing && (tripId === (initial?.tripId ?? '') || tripId === '')
    const snapshot = values.snapshot
    if (!snapshot || (!editing && !activeTrip)) return

    // New bills do NOT reserve a number here — `createBill` allocates it
    // atomically. The visible next-number hint is display-only.
    const humanNumber = editing ? String(initial.billNumber ?? initial.id) : ''
    const invoiceDate = editing ? initial.date : new Date().toISOString().slice(0, 10)
    const tripFields = isInitialTrip
      ? {
          tripId: initial.tripId,
          groupType: initial.groupType,
          destination: initial.destination,
          packageName: initial.packageName,
          travelDate: initial.travelDate,
        }
      : {
          tripId: activeTrip?.id ?? initial?.tripId ?? tripId,
          groupType: activeTrip?.groupType ?? initial?.groupType,
          destination: activeTrip?.destination ?? initial?.destination,
          packageName: activeTrip?.packageName ?? initial?.packageName,
          travelDate: activeTrip?.date ?? initial?.travelDate,
        }

    const base = {
      ...(editing ? { id: humanNumber, billNumber: humanNumber } : {}),
      ...tripFields,
      date: invoiceDate,
      status: editing ? initial.status : 'Draft',
      customerName: values.customerName.trim(),
      customerAddress: values.customerAddress,
      customerPhone: values.customerPhone,
      customerEmail: values.customerEmail,
      sellerGstin: values.gstEnabled ? companyGstin : '',
      customerGstin: values.gstEnabled ? values.customerGstin.trim() : '',
      travellers: Number(snapshot.travellers),
      days: Number(snapshot.days),
      /* THE SNAPSHOT — frozen at issue time */
      pricePerPerson: Number(snapshot.pricePerPerson),
      extraCharges: values.extraCharges.filter((charge) => String(charge.label ?? '').trim()),
      discount: Number(values.discount) || 0,
      advancePaid: Number(values.advancePaid) || 0,
      paymentMode: values.paymentMode,
      paymentRef: values.paymentRef,
      notes: values.notes,
      gstEnabled: values.gstEnabled,
      gstType: values.gstEnabled ? values.gstType : null,
      gstRate: values.gstEnabled ? GST_RATE : 0,
    }

    // Calculate once and persist the frozen breakdown with the bill. Editing
    // overwrites these fields instead of adding tax on top of a prior total.
    const payload = { ...base, ...billGstPayload(base) }
    const issued = await onIssue(payload)

    // `issued` is the slash-form number the service persisted; only reset the
    // form when the write succeeded so nothing is lost on failure.
    if (issued !== false) {
      setTripId('')
      setValues(blankBillDraft())
      setErrors({})
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? `Edit draft bill — ${initial?.billNumber ?? initial?.id}` : 'Generate a bill'}
      description={
        editing
          ? 'Update this draft and save it back to the same bill number.'
          : 'Pick the completed trip, add billing details, then preview and print.'
      }
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={busy || companyGstinMissing || (!editing && !values.snapshot)}
            onClick={handleIssue}
          >
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create & preview'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {!editing && (
          <p className="rounded-2xl bg-sand-50 px-4 py-3 text-xs leading-relaxed text-navy-500 ring-1 ring-inset ring-sand-200">
            Next number preview:{' '}
            <strong className="font-mono text-navy-900">{nextBillId()}</strong>. The final number
            is reserved atomically when you save, so two admins can never receive the same one.
          </p>
        )}

        <SelectInput
          id="gen-trip"
          label="Completed trip"
          required
          value={tripId}
          onChange={handleTripChange}
          options={[
            ...(initial &&
            initial.tripId &&
            !completedTrips.some((item) => item.id === initial.tripId)
              ? [
                  {
                    value: initial.tripId,
                    label: `${initial.tripId} · ${initial.customerName} · ${formatDate(initial.travelDate)}`,
                  },
                ]
              : []),
            ...completedTrips.map((item) => ({
              value: item.id,
              label: `${item.id} · ${item.customerName} · ${formatDate(item.date)}`,
            })),
          ]}
          placeholder={`${completedTrips.length} completed trips available`}
          hint="Only Completed trips can be billed."
          error={errors.trip}
        />

        <div className="rounded-2xl border border-sand-200 bg-sand-50 p-4 sm:p-5">
          <ToggleSwitch
            id="gen-gst-enabled"
            checked={values.gstEnabled}
            onChange={setGstEnabled}
            label="Include GST"
            description="Switch on for a GST invoice. The company GSTIN is applied automatically and the rate is fixed at 18%."
            onLabel="GST Enabled"
            offLabel="GST Disabled"
          />

          {values.gstEnabled && (
            <div className="mt-4 space-y-4 border-t border-sand-200 pt-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormInput
                  id="gen-customer-gstin"
                  label="Customer GSTIN (optional)"
                  value={values.customerGstin}
                  onChange={set('customerGstin')}
                  placeholder="32ABCDE1234F1Z5"
                />
                <SelectInput
                  id="gen-gst-type"
                  label="GST calculation type"
                  required
                  value={values.gstType}
                  onChange={set('gstType')}
                  options={GST_TYPES}
                  error={errors.gstType}
                />
              </div>
              {companyGstinMissing ? (
                <p
                  role="alert"
                  className="rounded-xl bg-crimson-50 px-3.5 py-2.5 text-[0.6875rem] font-semibold leading-relaxed text-crimson-700 ring-1 ring-inset ring-crimson-200"
                >
                  Company GSTIN is not configured. Add it to the company profile before generating
                  a GST invoice.
                </p>
              ) : (
                <p className="rounded-xl bg-white px-3.5 py-2.5 text-[0.6875rem] leading-relaxed text-navy-500 ring-1 ring-inset ring-sand-200">
                  GST is calculated at <strong className="text-navy-900">18%</strong> on the amount
                  after discount. Intra-state bills split it into CGST and SGST; inter-state bills
                  charge IGST. Company GSTIN{' '}
                  <strong className="text-navy-900">{companyGstin}</strong> is applied
                  automatically.
                </p>
              )}
              {errors.companyGstin && (
                <p className="text-[0.6875rem] font-semibold text-crimson-700">
                  {errors.companyGstin}
                </p>
              )}
            </div>
          )}
        </div>

        {values.snapshot && (
          <>
            <p className="rounded-2xl bg-gold-50 px-4 py-3 text-xs leading-relaxed text-gold-700 ring-1 ring-inset ring-gold-200">
              Snapshot locked at issue:{' '}
              <strong className="tabular-nums">
                {values.snapshot.travellers} pax × ₹
                {Number(values.snapshot.pricePerPerson).toLocaleString('en-IN')}
              </strong>{' '}
              — this trip's agreed rate, independent of today's package price.
            </p>

            <FormInput
              id="gen-name"
              label="Billed-to name"
              value={values.customerName}
              onChange={set('customerName')}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormInput id="gen-phone" label="Phone" value={values.customerPhone} onChange={set('customerPhone')} placeholder="+91 …" />
              <FormInput
                id="gen-email"
                type="email"
                label="Email"
                value={values.customerEmail}
                onChange={set('customerEmail')}
                placeholder="accounts@…"
              />
              <FormInput
                id="gen-address"
                label="Address"
                value={values.customerAddress}
                onChange={set('customerAddress')}
                className="sm:col-span-2"
              />
              <FormInput
                id="gen-discount"
                type="number"
                label="Discount"
                prefix="₹"
                min="0"
                value={values.discount}
                onChange={set('discount')}
                error={errors.discount}
              />
              <FormInput
                id="gen-advance"
                type="number"
                label="Advance received"
                prefix="₹"
                min="0"
                value={values.advancePaid}
                onChange={set('advancePaid')}
                error={errors.advancePaid}
              />
              <SelectInput
                id="gen-mode"
                label="Payment mode"
                value={values.paymentMode}
                onChange={set('paymentMode')}
                options={PAYMENT_MODES}
              />
              <FormInput
                id="gen-ref"
                label="Payment reference"
                value={values.paymentRef}
                onChange={set('paymentRef')}
                placeholder="NEFT / UPI / cheque no."
              />
            </div>

            <div className="rounded-2xl bg-navy-950 p-5 text-white shadow-card">
              <p className="font-utility text-[0.625rem] font-bold tracking-[0.18em] text-bone-200 uppercase">
                Live bill total
              </p>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-navy-300">Subtotal</dt>
                  <dd className="font-semibold tabular-nums">{formatCurrencyPrecise(liveTotals.grossAmount)}</dd>
                </div>
                {liveTotals.discount > 0 && (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-navy-300">Discount</dt>
                    <dd className="font-semibold tabular-nums">− {formatCurrencyPrecise(liveTotals.discount)}</dd>
                  </div>
                )}
                {values.gstEnabled ? (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-navy-300">Taxable amount</dt>
                      <dd className="font-semibold tabular-nums">{formatCurrencyPrecise(liveTotals.taxableAmount)}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-navy-300">GST @ {formatGstRate(liveTotals.gstRate)}%</dt>
                      <dd className="font-semibold tabular-nums">{formatCurrencyPrecise(liveTotals.gstAmount)}</dd>
                    </div>
                    {liveTotals.gstType === GST_TYPE_INTER ? (
                      <div className="flex items-center justify-between gap-3 pl-3 text-xs">
                        <dt className="text-navy-400">IGST</dt>
                        <dd className="font-semibold tabular-nums">{formatCurrencyPrecise(liveTotals.igstAmount)}</dd>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-3 pl-3 text-xs">
                          <dt className="text-navy-400">CGST @ {formatGstRate(liveTotals.gstRate / 2)}%</dt>
                          <dd className="font-semibold tabular-nums">{formatCurrencyPrecise(liveTotals.cgstAmount)}</dd>
                        </div>
                        <div className="flex items-center justify-between gap-3 pl-3 text-xs">
                          <dt className="text-navy-400">SGST @ {formatGstRate(liveTotals.gstRate / 2)}%</dt>
                          <dd className="font-semibold tabular-nums">{formatCurrencyPrecise(liveTotals.sgstAmount)}</dd>
                        </div>
                      </>
                    )}
                  </>
                ) : null}
                <div className="flex items-end justify-between gap-3 border-t border-white/10 pt-3">
                  <dt className="font-bold">{values.gstEnabled ? 'Final payable' : 'Final amount'}</dt>
                  <dd className="font-display text-xl font-extrabold tabular-nums">
                    {formatCurrencyPrecise(liveTotals.finalPayableAmount)}
                  </dd>
                </div>
              </dl>
            </div>

            <TextArea
              id="gen-notes"
              label="Notes on the bill"
              value={values.notes}
              onChange={set('notes')}
              rows={3}
              maxLength={300}
              placeholder="e.g. Balance settled on …; purchase order reference…"
            />
          </>
        )}
      </div>
    </Modal>
  )
}

/**
 * Full-screen preview rendered through a portal. While open, `<body>` gets
 * `bill-open` so the print stylesheet hides #root and prints only the sheet.
 */
function PrintOverlay({ bill, onClose }) {
  const toast = useToast()
  const [downloading, setDownloading] = useState(false)
  useEscapeKey(onClose, Boolean(bill))

  useEffect(() => {
    if (!bill) return undefined
    document.body.classList.add('bill-open')
    return () => document.body.classList.remove('bill-open')
  }, [bill])

  const handleDownload = async () => {
    if (downloading) return
    const sheet = document.querySelector('.print-sheet')
    if (!sheet) {
      toast('Nothing to download.', 'error')
      return
    }
    setDownloading(true)
    try {
      // Load the PDF stack only when an invoice is actually downloaded.
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ])
      const canvas = await html2canvas(sheet, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      })
      const imgData = canvas.toDataURL('image/png')
      const pdf = new jsPDF('p', 'mm', 'a4')
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      const margin = 12
      const usableWidth = pageWidth - margin * 2
      const usableHeight = pageHeight - margin * 2
      let imgWidth = usableWidth
      let imgHeight = (canvas.height * imgWidth) / canvas.width
      if (imgHeight > usableHeight && imgHeight <= usableHeight * 1.05) {
        imgHeight = usableHeight
        imgWidth = (canvas.width * imgHeight) / canvas.height
      }
      const xOffset = margin + (usableWidth - imgWidth) / 2
      pdf.addImage(imgData, 'PNG', xOffset, margin, imgWidth, imgHeight)
      let heightLeft = imgHeight - usableHeight
      while (heightLeft > 2) {
        const position = margin - (imgHeight - heightLeft)
        pdf.addPage()
        pdf.addImage(imgData, 'PNG', xOffset, position, imgWidth, imgHeight)
        heightLeft -= usableHeight
      }
      const fileName = `${billNumberOf(bill)}.pdf`
      pdf.save(fileName)
      toast('Invoice downloaded.', 'success')
    } catch (err) {
      toast(err?.message ?? 'Could not download the invoice.', 'error')
    } finally {
      setDownloading(false)
    }
  }

  if (!bill) return null

  return createPortal(
    <div className="admin-bill-overlay fixed inset-0 z-150 overflow-y-auto bg-navy-950/75 p-4 backdrop-blur-sm sm:p-8">
      <div className="mx-auto w-full max-w-3xl space-y-5">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Button variant="light" size="sm" icon={ArrowLeft} onClick={onClose}>
            Back to bills
          </Button>

          <p className="text-[0.6875rem] font-bold tracking-[0.14em] text-white/70 uppercase">
            Bill preview · {billNumberOf(bill)}
          </p>

          <div className="flex gap-2">
            <Button
              variant="light"
              size="sm"
              icon={Download}
              loading={downloading}
              disabled={downloading}
              onClick={handleDownload}
            >
              {downloading ? 'Preparing…' : 'Download'}
            </Button>
            <Button variant="primary" size="sm" icon={Printer} onClick={() => window.print()}>
              Print
            </Button>
          </div>
        </div>

        <BillPreview bill={bill} />
      </div>
    </div>,
    document.body,
  )
}
