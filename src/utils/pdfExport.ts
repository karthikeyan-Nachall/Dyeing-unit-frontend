import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { DyeingEntry } from '@/components/CreateEntryDialog'

interface ExportOptions {
  entries: DyeingEntry[]
  filename?: string
  startDate?: string
  endDate?: string
}

export const exportTableToPDF = ({ entries, filename = 'dyeing-entries.pdf', startDate, endDate }: ExportOptions) => {
  // Create new PDF document
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  })

  // Add title
  doc.setFontSize(18)
  doc.setFont('helvetica', 'bold')
  doc.text('Dyeing Unit - Entry Records', 14, 15)

  // Add export date and filters
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.text(`Exported on: ${new Date().toLocaleString()}`, 14, 22)
  
  let yPos = 27
  if (startDate || endDate) {
    let dateRangeText = 'Date Range: '
    if (startDate && endDate) {
      dateRangeText += `${new Date(startDate).toLocaleDateString()} to ${new Date(endDate).toLocaleDateString()}`
    } else if (startDate) {
      dateRangeText += `From ${new Date(startDate).toLocaleDateString()}`
    } else if (endDate) {
      dateRangeText += `Until ${new Date(endDate).toLocaleDateString()}`
    }
    doc.text(dateRangeText, 14, yPos)
    yPos += 5
  }
  
  doc.text(`Total Entries: ${entries.length}`, 14, yPos)

  // Prepare table data
  const tableData = entries.map((entry) => [
    new Date(entry.date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }),
    entry.machine,
    entry.color,
    entry.customer,
    entry.dcNo,
    entry.weight,
    entry.loadingTime ? entry.loadingTime.substring(0, 5) : '-',
    entry.unloadingTime ? entry.unloadingTime.substring(0, 5) : '-',
    entry.totalHours ? `${entry.totalHours}h` : '-',
    entry.process,
    entry.remarks || '-'
  ])

  // Calculate startY based on whether we have date range
  const startY = (startDate || endDate) ? 37 : 32
  
  // Add table
  autoTable(doc, {
    startY,
    head: [
      [
        'Date',
        'Machine',
        'Color',
        'Customer',
        'D.C. NO',
        'Weight',
        'Loading',
        'Unloading',
        'Total Hrs',
        'Process',
        'Remarks'
      ]
    ],
    body: tableData,
    styles: {
      fontSize: 8,
      cellPadding: 2,
      overflow: 'linebreak',
      halign: 'left'
    },
    headStyles: {
      fillColor: [59, 130, 246], // Blue color
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center'
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251] // Light gray
    },
    columnStyles: {
      0: { cellWidth: 22 }, // Date
      1: { cellWidth: 20 }, // Machine
      2: { cellWidth: 18 }, // Color
      3: { cellWidth: 25 }, // Customer
      4: { cellWidth: 18 }, // D.C. NO
      5: { cellWidth: 18 }, // Weight
      6: { cellWidth: 16 }, // Loading
      7: { cellWidth: 16 }, // Unloading
      8: { cellWidth: 16 }, // Total Hrs
      9: { cellWidth: 22 }, // Process
      10: { cellWidth: 30 } // Remarks
    },
    margin: { top: startY, left: 14, right: 14 },
    didDrawPage: (data) => {
      // Add page numbers
      const pageCount = (doc as any).internal.getNumberOfPages()
      doc.setFontSize(8)
      doc.setFont('helvetica', 'normal')
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        doc.internal.pageSize.getWidth() / 2,
        doc.internal.pageSize.getHeight() - 10,
        { align: 'center' }
      )
    }
  })

  // Add footer with shift legend
  const finalY = (doc as any).lastAutoTable.finalY || 32
  if (finalY < doc.internal.pageSize.getHeight() - 40) {
    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.text('Shift Information:', 14, finalY + 10)
    
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.text('• Day Shift: 6:00 AM - 6:00 PM (Entries shown with amber background in system)', 14, finalY + 15)
    doc.text('• Night Shift: 6:00 PM - 6:00 AM (Entries shown with blue background in system)', 14, finalY + 20)
  }

  // Save the PDF
  doc.save(filename)
}

