(define-constant ERR-NOT-AUTHORIZED (err u300))
(define-constant ERR-INVALID-DEVICE (err u301))
(define-constant ERR-NOT-DEVICE-OWNER (err u302))
(define-constant ERR-INVALID-EVENT-TYPE (err u303))
(define-constant ERR-INVALID-DATA (err u304))
(define-constant ERR-INVALID-TIMESTAMP (err u305))
(define-constant ERR-EVENT-ALREADY-EXISTS (err u306))
(define-constant ERR-EVENT-NOT-FOUND (err u307))
(define-constant ERR-INVALID-MAX-EVENTS (err u308))
(define-constant ERR-INVALID-LOG-FEE (err u309))
(define-constant ERR-AUTHORITY-NOT-VERIFIED (err u310))
(define-constant ERR-INVALID-PATIENT-ID (err u311))
(define-constant ERR-INVALID-SEVERITY (err u312))
(define-constant ERR-INVALID-CATEGORY (err u313))
(define-constant ERR-MAX-EVENTS-EXCEEDED (err u314))
(define-constant ERR-INVALID-UPDATE-PARAM (err u315))
(define-constant ERR-INVALID-STATUS (err u316))
(define-constant ERR-INVALID-LOCATION (err u317))
(define-constant ERR-INVALID-METADATA (err u318))
(define-constant ERR-BATCH-TOO_LARGE (err u319))
(define-constant ERR-INVALID-BATCH (err u320))
(define-data-var next-event-id uint u0)
(define-data-var max-events uint u100000)
(define-data-var log-fee uint u10)
(define-data-var authority-contract (optional principal) none)
(define-data-var logger-status bool true)
(define-map events
  uint
  {
    device-id: (string-ascii 64),
    patient-id: (string-ascii 64),
    event-type: (string-ascii 50),
    severity: uint,
    category: (string-ascii 50),
    timestamp: uint,
    location: (string-ascii 100),
    data: (buff 1024),
    metadata: (buff 512),
    status: bool
  }
)
(define-map events-by-device
  (string-ascii 64)
  (list 1000 uint))
(define-map events-by-patient
  (string-ascii 64)
  (list 1000 uint))
(define-map event-updates
  uint
  {
    update-timestamp: uint,
    updater: principal,
    new-data: (buff 1024),
    new-status: bool
  }
)
(define-read-only (get-event (id uint))
  (map-get? events id)
)
(define-read-only (get-event-updates (id uint))
  (map-get? event-updates id)
)
(define-read-only (get-events-by-device (device-id (string-ascii 64)))
  (map-get? events-by-device device-id)
)
(define-read-only (get-events-by-patient (patient-id (string-ascii 64)))
  (map-get? events-by-patient patient-id)
)
(define-read-only (is-event-logged (id uint))
  (is-some (map-get? events id))
)
(define-private (validate-device-id (device-id (string-ascii 64)))
  (if (and (> (len device-id) u0) (<= (len device-id) u64))
    (ok true)
    (err ERR-INVALID-DEVICE)
  )
)
(define-private (validate-patient-id (patient-id (string-ascii 64)))
  (if (and (> (len patient-id) u0) (<= (len patient-id) u64))
    (ok true)
    (err ERR-INVALID-PATIENT-ID)
  )
)
(define-private (validate-event-type (event-type (string-ascii 50)))
  (if (and (> (len event-type) u0) (<= (len event-type) u50))
    (ok true)
    (err ERR-INVALID-EVENT-TYPE)
  )
)
(define-private (validate-severity (severity uint))
  (if (and (>= severity u0) (<= severity u10))
    (ok true)
    (err ERR-INVALID-SEVERITY)
  )
)
(define-private (validate-category (category (string-ascii 50)))
  (if (and (> (len category) u0) (<= (len category) u50))
    (ok true)
    (err ERR-INVALID-CATEGORY)
  )
)
(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
    (ok true)
    (err ERR-INVALID-TIMESTAMP)
  )
)
(define-private (validate-location (loc (string-ascii 100)))
  (if (<= (len loc) u100)
    (ok true)
    (err ERR-INVALID-LOCATION)
  )
)
(define-private (validate-data (data (buff 1024)))
  (if (<= (len data) u1024)
    (ok true)
    (err ERR-INVALID-DATA)
  )
)
(define-private (validate-metadata (metadata (buff 512)))
  (if (<= (len metadata) u512)
    (ok true)
    (err ERR-INVALID-METADATA)
  )
)
(define-private (validate-status (status bool))
  (ok true)
)
(define-private (validate-principal (p principal))
  (if (not (is-eq p tx-sender))
    (ok true)
    (err ERR-NOT-AUTHORIZED)
  )
)
(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)
(define-public (set-max-events (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-INVALID-MAX-EVENTS))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-events new-max)
    (ok true)
  )
)
(define-public (set-log-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-LOG-FEE))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set log-fee new-fee)
    (ok true)
  )
)
(define-public (set-logger-status (new-status bool))
  (begin
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set logger-status new-status)
    (ok true)
  )
)
(define-public (log-event
  (device-id (string-ascii 64))
  (patient-id (string-ascii 64))
  (event-type (string-ascii 50))
  (severity uint)
  (category (string-ascii 50))
  (location (string-ascii 100))
  (data (buff 1024))
  (metadata (buff 512))
)
  (let (
    (next-id (var-get next-event-id))
    (current-max (var-get max-events))
    (authority (var-get authority-contract))
    (device-owner (unwrap! (contract-call? .DeviceRegistry get-device-owner device-id) (err ERR-INVALID-DEVICE)))
  )
    (asserts! (var-get logger-status) (err ERR-INVALID-STATUS))
    (asserts! (< next-id current-max) (err ERR-MAX-EVENTS-EXCEEDED))
    (try! (validate-device-id device-id))
    (try! (validate-patient-id patient-id))
    (try! (validate-event-type event-type))
    (try! (validate-severity severity))
    (try! (validate-category category))
    (try! (validate-location location))
    (try! (validate-data data))
    (try! (validate-metadata metadata))
    (asserts! (is-eq tx-sender device-owner) (err ERR-NOT-DEVICE-OWNER))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get log-fee) tx-sender authority-recipient))
    )
    (map-set events next-id
      {
        device-id: device-id,
        patient-id: patient-id,
        event-type: event-type,
        severity: severity,
        category: category,
        timestamp: block-height,
        location: location,
        data: data,
        metadata: metadata,
        status: true
      }
    )
    (map-set events-by-device device-id
      (unwrap! (as-max-len? (append (default-to (list) (map-get? events-by-device device-id)) next-id) u1000) (err ERR-INVALID-BATCH))
    )
    (map-set events-by-patient patient-id
      (unwrap! (as-max-len? (append (default-to (list) (map-get? events-by-patient patient-id)) next-id) u1000) (err ERR-INVALID-BATCH))
    )
    (var-set next-event-id (+ next-id u1))
    (print { event: "event-logged", id: next-id })
    (ok next-id)
  )
)
(define-public (update-event
  (event-id uint)
  (new-data (buff 1024))
  (new-status bool)
)
  (let ((event (map-get? events event-id)))
    (match event
      e
        (begin
          (asserts! (is-eq tx-sender (unwrap! (contract-call? .DeviceRegistry get-device-owner (get device-id e)) (err ERR-INVALID-DEVICE))) (err ERR-NOT-AUTHORIZED))
          (try! (validate-data new-data))
          (try! (validate-status new-status))
          (map-set events event-id
            (merge e
              {
                data: new-data,
                status: new-status,
                timestamp: block-height
              }
            )
          )
          (map-set event-updates event-id
            {
              update-timestamp: block-height,
              updater: tx-sender,
              new-data: new-data,
              new-status: new-status
            }
          )
          (print { event: "event-updated", id: event-id })
          (ok true)
        )
      (err ERR-EVENT-NOT-FOUND)
    )
  )
)
(define-public (log-batch-events
  (events-list (list 10 {device-id: (string-ascii 64), patient-id: (string-ascii 64), event-type: (string-ascii 50), severity: uint, category: (string-ascii 50), location: (string-ascii 100), data: (buff 1024), metadata: (buff 512)}))
)
  (fold log-single-event events-list (ok u0))
)
(define-private (log-single-event
  (entry {device-id: (string-ascii 64), patient-id: (string-ascii 64), event-type: (string-ascii 50), severity: uint, category: (string-ascii 50), location: (string-ascii 100), data: (buff 1024), metadata: (buff 512)})
  (acc (response uint uint))
)
  (let ((result (log-event (get device-id entry) (get patient-id entry) (get event-type entry) (get severity entry) (get category entry) (get location entry) (get data entry) (get metadata entry))))
    (match result success (+ acc success) error acc)
  )
)
(define-public (get-event-count)
  (ok (var-get next-event-id))
)
(define-public (check-event-existence (id uint))
  (ok (is-event-logged id))
)