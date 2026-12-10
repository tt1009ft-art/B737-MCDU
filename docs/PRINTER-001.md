# PRINTER-001

Shared spooler uses the existing ACARS queue as canonical storage, adds source ACMS/ACARS/BITE and separate software channel. Each job preserves immutable content and source metadata. QUEUED→PRINTING→COMPLETED or FAILED. Power, paper, jam, failure and queue capacity inhibit success. Retry through REPRINT; paper cut only changes viewer. SLEW, RESET, TEST, remote EVENT/PRINT and TXT / browser print-to-PDF are simulator controls. ACARS MESSAGE PRINTING uses spooler state. Actual printer controls, timing, portable BITE connection and paper transport remain UNVERIFIED.
