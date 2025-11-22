// Constants
const DB_KEY = 'vasantham_db';
const SERIAL_KEY = 'vasantham_serial';

class App {
    constructor() {
        this.entries = JSON.parse(localStorage.getItem(DB_KEY)) || [];
        this.currentSerial = parseInt(localStorage.getItem(SERIAL_KEY)) || 1000;
        this.editingId = null;
        this.init();
    }

    init() {
        this.cacheDOM();
        this.bindEvents();
        this.renderTable();
        this.startClock();
        this.setupNavigation();
        // Start on Home Page
        this.navigateToSection('home');
    }

    cacheDOM() {
        this.form = document.getElementById('billing-form');
        this.tableBody = document.querySelector('#records-table tbody');
        this.searchInput = document.getElementById('search-input');
        this.printArea = document.getElementById('print-area');

        this.inputs = {
            id: document.getElementById('entry-id'),
            name: document.getElementById('customer-name'),
            address: document.getElementById('customer-address'),
            location: document.getElementById('property-location'),
            type: document.getElementById('deed-type'),
            value: document.getElementById('doc-value'),
            fees: document.getElementById('writer-fees'),
            feesWords: document.getElementById('fees-words')
        };

        // Export Elements
        this.exportBtn = document.getElementById('download-records-btn');
        this.clearFiltersBtn = document.getElementById('clear-filters-btn');
        this.serialFrom = document.getElementById('serial-from');
        this.serialTo = document.getElementById('serial-to');
        this.dateFrom = document.getElementById('date-from');
        this.dateTo = document.getElementById('date-to');
    }

    bindEvents() {
        this.form.addEventListener('submit', this.handleSubmit.bind(this));
        document.getElementById('clear-btn').addEventListener('click', this.resetForm.bind(this));
        document.getElementById('save-print-btn').addEventListener('click', this.handleSaveAndPrint.bind(this));
        this.searchInput.addEventListener('input', this.handleSearch.bind(this));

        // Table Actions
        this.tableBody.addEventListener('click', (e) => {
            const btn = e.target.closest('.action-btn');
            if (!btn) return;

            const id = btn.dataset.id;
            if (btn.classList.contains('edit')) this.editEntry(id);
            if (btn.classList.contains('delete')) this.deleteEntry(id);
            if (btn.classList.contains('print')) this.printEntry(id);
        });

        // Auto-calculate fees
        this.inputs.value.addEventListener('input', this.calculateFees.bind(this));
        this.inputs.value.addEventListener('blur', this.calculateFees.bind(this));

        // Export Events
        this.exportBtn.addEventListener('click', this.exportToPDF.bind(this));
        this.clearFiltersBtn.addEventListener('click', this.clearFilters.bind(this));
    }

    calculateFees() {
        const valueStr = this.inputs.value.value;
        const value = this.parseCurrency(valueStr);

        if (!value || isNaN(value)) {
            this.inputs.fees.value = '';
            this.inputs.feesWords.textContent = '';
            return;
        }

        // Revised Fee Calculation Logic (Standard Slab)
        let fees = 0;
        if (value <= 10000) {
            fees = 100;
        } else if (value <= 50000) {
            fees = 250;
        } else if (value <= 100000) {
            fees = 500;
        } else {
            const excess = value - 100000;
            const steps = Math.ceil(excess / 100000);
            fees = 500 + (steps * 100);
        }

        this.inputs.fees.value = fees;
        this.inputs.feesWords.textContent = this.numberToWords(fees) + ' Rupees Only';
    }

    parseCurrency(str) {
        if (!str) return 0;
        return parseFloat(str.toString().replace(/[^0-9.]/g, '')) || 0;
    }

    numberToWords(num) {
        const a = ['', 'One ', 'Two ', 'Three ', 'Four ', 'Five ', 'Six ', 'Seven ', 'Eight ', 'Nine ', 'Ten ', 'Eleven ', 'Twelve ', 'Thirteen ', 'Fourteen ', 'Fifteen ', 'Sixteen ', 'Seventeen ', 'Eighteen ', 'Nineteen '];
        const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

        if ((num = num.toString()).length > 9) return 'overflow';
        const n = ('000000000' + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
        if (!n) return;
        let str = '';
        str += (n[1] != 0) ? (a[Number(n[1])] || b[n[1][0]] + ' ' + a[n[1][1]]) + 'Crore ' : '';
        str += (n[2] != 0) ? (a[Number(n[2])] || b[n[2][0]] + ' ' + a[n[2][1]]) + 'Lakh ' : '';
        str += (n[3] != 0) ? (a[Number(n[3])] || b[n[3][0]] + ' ' + a[n[3][1]]) + 'Thousand ' : '';
        str += (n[4] != 0) ? (a[Number(n[4])] || b[n[4][0]] + ' ' + a[n[4][1]]) + 'Hundred ' : '';
        str += (n[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + ' ' + a[n[5][1]]) : '';
        return str;
    }

    handleSaveAndPrint() {
        if (this.form.checkValidity()) {
            const id = this.processFormSubmit();
            if (id) {
                this.printEntry(id);
            }
        } else {
            this.form.reportValidity();
        }
    }

    handleSubmit(e) {
        e.preventDefault();
        this.processFormSubmit();
    }

    processFormSubmit() {
        const rawValue = this.parseCurrency(this.inputs.value.value);

        const data = {
            name: this.inputs.name.value,
            address: this.inputs.address.value,
            location: this.inputs.location.value,
            type: this.inputs.type.value,
            value: rawValue,
            fees: this.inputs.fees.value,
            feesWords: this.inputs.feesWords.textContent,
            date: new Date().toLocaleDateString('en-IN')
        };

        let id;
        if (this.editingId) {
            id = this.updateEntry(this.editingId, data);
        } else {
            id = this.createEntry(data);
        }

        this.resetForm();
        this.renderTable();
        this.saveData();
        return id;
    }

    createEntry(data) {
        const id = Date.now().toString();
        const newEntry = {
            ...data,
            id: id,
            serialNo: this.currentSerial++
        };
        this.entries.unshift(newEntry);
        localStorage.setItem(SERIAL_KEY, this.currentSerial);
        return id;
    }

    updateEntry(id, data) {
        const index = this.entries.findIndex(e => e.id === id);
        if (index !== -1) {
            this.entries[index] = { ...this.entries[index], ...data };
        }
        return id;
    }

    deleteEntry(id) {
        if (confirm('Are you sure you want to delete this record?')) {
            this.entries = this.entries.filter(e => e.id !== id);
            this.saveData();
            this.renderTable();
        }
    }

    editEntry(id) {
        const entry = this.entries.find(e => e.id === id);
        if (!entry) return;

        this.editingId = id;
        this.inputs.id.value = entry.id;
        this.inputs.name.value = entry.name;
        this.inputs.address.value = entry.address || '';
        this.inputs.location.value = entry.location;
        this.inputs.type.value = entry.type;

        // Format value for display
        const formatted = new Intl.NumberFormat('en-IN').format(entry.value);
        this.inputs.value.value = formatted;

        // Trigger calculation
        this.calculateFees();

        // Scroll to form
        this.form.scrollIntoView({ behavior: 'smooth' });
        document.getElementById('save-btn').textContent = 'Update Entry';
    }

    resetForm() {
        this.form.reset();
        this.editingId = null;
        this.inputs.id.value = '';
        this.inputs.feesWords.textContent = '';
        document.getElementById('save-btn').textContent = 'Save Entry';
    }

    saveData() {
        localStorage.setItem(DB_KEY, JSON.stringify(this.entries));
    }

    renderTable(filterText = '') {
        const filtered = this.entries.filter(entry =>
            (entry.name && entry.name.toLowerCase().includes(filterText.toLowerCase())) ||
            (entry.serialNo && entry.serialNo.toString().includes(filterText)) ||
            (entry.location && entry.location.toLowerCase().includes(filterText.toLowerCase()))
        );

        if (filtered.length === 0) {
            this.tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 2rem;">No records found</td></tr>';
            return;
        }

        this.tableBody.innerHTML = filtered.map(entry => `
            <tr>
                <td><span class="serial-badge">#${entry.serialNo}</span></td>
                <td>${entry.date}</td>
                <td><div class="fw-bold">${entry.name}</div><div class="text-muted text-sm">${entry.address || ''}</div></td>
                <td>${entry.location}</td>
                <td><span class="type-badge">${entry.type}</span></td>
                <td>₹${parseFloat(entry.value).toLocaleString('en-IN')}</td>
                <td>
                    <div class="action-buttons">
                        <button class="action-btn edit" data-id="${entry.id}" title="Edit">✎</button>
                        <button class="action-btn print" data-id="${entry.id}" title="Print">🖨️</button>
                        <button class="action-btn delete" data-id="${entry.id}" title="Delete">🗑️</button>
                    </div>
                </td>
            </tr>
        `).join('');
    }

    handleSearch(e) {
        this.renderTable(e.target.value);
    }

    printEntry(id) {
        const entry = this.entries.find(e => e.id === id);
        if (!entry) return;

        const template = this.generateReceiptHTML(entry);
        this.printArea.innerHTML = `<div class="print-page">${template}</div><div class="print-page">${template}</div>`;

        window.print();
    }

    generateReceiptHTML(entry) {
        return `
            <div class="form-g-container">
                <div class="form-header">
                    <h1>FORM G</h1>
                </div>
                
                <div class="form-meta-row">
                    <div class="meta-left">S.No. <strong>${entry.serialNo}</strong></div>
                    <div class="meta-center">(See rule No. (14)3)</div>
                    <div class="meta-right">Date : <strong>${entry.date}</strong></div>
                </div>

                <div class="form-body">
                    <p class="declaration-text">
                        Received from Mr./Mrs. <strong>${entry.name}</strong>, Residing at <strong>${entry.address || ''}</strong>. 
                        a sum of <strong>Rs. ${entry.fees}</strong> (<strong>${entry.feesWords}</strong>) 
                        being the charges for writing/Drafted the Document.
                    </p>

                    <div class="details-section">
                        <h3>Details :-</h3>
                        <div class="detail-row">
                            <span class="detail-label">Deed Type</span>
                            <span class="detail-sep">:</span>
                            <span class="detail-val"><strong>${entry.type}</strong></span>
                        </div>
                        <div class="detail-row">
                            <span class="detail-label">Value</span>
                            <span class="detail-sep">:</span>
                            <span class="detail-val"><strong>${parseFloat(entry.value).toLocaleString('en-IN')}/-</strong></span>
                        </div>
                        <div class="detail-row">
                            <span class="detail-label">Property Location</span>
                            <span class="detail-sep">:</span>
                            <span class="detail-val"><strong>${entry.location}</strong></span>
                        </div>
                    </div>
                </div>

                <div class="form-footer">
                    <div class="signature-section customer-sig">
                        <p class="sig-title">Signature of <strong>${entry.name}</strong></p>
                    </div>
                    <div class="signature-section">
                        <p class="sig-title">Signature of Licence Holder</p>
                        <div class="license-details">
                            <p class="name"><strong>T.Selvanesan,</strong></p>
                            <p>Document Writer</p>
                            <p>Licence No. B61/MDI/92</p>
                            <p>Cholampettai, Mailaduthurai Taluk</p>
                            <p class="cell">Cell No. 9443131262.</p>
                            <p class="cell">9965288635.</p>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    setupNavigation() {
        const navButtons = document.querySelectorAll('.nav-btn');
        const featureCards = document.querySelectorAll('.feature-card');
        const logo = document.getElementById('app-logo');

        // Logo Navigation
        if (logo) {
            logo.addEventListener('click', () => {
                this.navigateToSection('home');
            });
        }

        // Button Navigation
        navButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                const target = btn.dataset.target;
                this.navigateToSection(target);
            });
        });

        // Card Navigation
        featureCards.forEach(card => {
            card.addEventListener('click', () => {
                const target = card.dataset.navigate;
                this.navigateToSection(target);
            });
        });
    }

    navigateToSection(sectionId) {
        // Hide all sections
        document.querySelectorAll('section').forEach(section => {
            section.classList.remove('active-section');
            section.classList.add('hidden-section');
        });

        // Show target section
        const targetSection = document.getElementById(sectionId);
        if (targetSection) {
            targetSection.classList.remove('hidden-section');
            targetSection.classList.add('active-section');
        }

        // Update active nav button
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.target === sectionId) {
                btn.classList.add('active');
            }
        });
    }

    startClock() {
        const updateTime = () => {
            const now = new Date();

            // Update Time
            const timeString = now.toLocaleTimeString('en-US', {
                hour12: true,
                hour: 'numeric',
                minute: '2-digit',
                second: '2-digit'
            });
            const timeEl = document.getElementById('current-time');
            if (timeEl) timeEl.textContent = timeString;

            // Update Date
            const dateString = now.toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
            const dateEl = document.getElementById('current-date');
            if (dateEl) dateEl.textContent = dateString;

            // Update Greeting
            const hour = now.getHours();
            let greeting = 'Welcome Back';
            if (hour < 12) greeting = 'Good Morning';
            else if (hour < 18) greeting = 'Good Afternoon';
            else greeting = 'Good Evening';

            const greetingEl = document.getElementById('greeting');
            if (greetingEl) greetingEl.textContent = greeting;
        };

        updateTime();
        setInterval(updateTime, 1000);
    }

    // Export Functionality
    clearFilters() {
        this.serialFrom.value = '';
        this.serialTo.value = '';
        this.dateFrom.value = '';
        this.dateTo.value = '';
    }

    exportToPDF() {
        // Get Filter Values
        const sFrom = parseInt(this.serialFrom.value);
        const sTo = parseInt(this.serialTo.value);
        const dFrom = this.dateFrom.value ? new Date(this.dateFrom.value) : null;
        const dTo = this.dateTo.value ? new Date(this.dateTo.value) : null;

        // Filter Entries
        const filteredEntries = this.entries.filter(entry => {
            let match = true;

            // Serial Number Filter
            if (!isNaN(sFrom) && entry.serialNo < sFrom) match = false;
            if (!isNaN(sTo) && entry.serialNo > sTo) match = false;

            // Date Filter
            if (dFrom || dTo) {
                const entryDate = new Date(entry.date); // Assuming entry.date is MM/DD/YYYY or similar
                if (dFrom && entryDate < dFrom) match = false;
                if (dTo && entryDate > dTo) match = false;
            }

            return match;
        });

        if (filteredEntries.length === 0) {
            alert('No records found for the selected range.');
            return;
        }

        // Generate PDF Content
        const content = document.createElement('div');
        content.innerHTML = `
            <h1 style="text-align: center; color: #4f46e5;">VASANTHAM Records</h1>
            <p style="text-align: center; margin-bottom: 20px;">Generated on: ${new Date().toLocaleString()}</p>
            <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
                <thead>
                    <tr style="background-color: #f3f4f6;">
                        <th style="border: 1px solid #ddd; padding: 8px;">Serial No</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Date</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Name</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Location</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Type</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Value</th>
                        <th style="border: 1px solid #ddd; padding: 8px;">Fees</th>
                    </tr>
                </thead>
                <tbody>
                    ${filteredEntries.map(entry => `
                        <tr>
                            <td style="border: 1px solid #ddd; padding: 8px;">${entry.serialNo}</td>
                            <td style="border: 1px solid #ddd; padding: 8px;">${entry.date}</td>
                            <td style="border: 1px solid #ddd; padding: 8px;">${entry.name}</td>
                            <td style="border: 1px solid #ddd; padding: 8px;">${entry.location}</td>
                            <td style="border: 1px solid #ddd; padding: 8px;">${entry.type}</td>
                            <td style="border: 1px solid #ddd; padding: 8px;">₹${parseFloat(entry.value).toLocaleString('en-IN')}</td>
                            <td style="border: 1px solid #ddd; padding: 8px;">₹${entry.fees}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
            <div style="margin-top: 20px; text-align: right; font-weight: bold;">
                Total Records: ${filteredEntries.length}
            </div>
        `;

        // PDF Options
        const opt = {
            margin: 10,
            filename: 'vasantham_records.pdf',
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2 },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };

        // Generate PDF
        html2pdf().set(opt).from(content).save();
    }
}

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    new App();
});
