export class TestCase {
  constructor({ name, baseUrl, settings, groups, testName, steps }) {
    // Support both new (name, groups) and legacy (testName, steps) fields
    this.name = name || testName || 'UnnamedTest';
    this.baseUrl = baseUrl;
    this.settings = settings || { headless: true, timeout: 30000 };
    this.groups = Array.isArray(groups) && groups.length > 0 ? groups : (
      Array.isArray(steps) && steps.length > 0 ? [{ id: 1, name: 'Default Group', steps }] : []
    );
  }
  static fromJson(json) {
    // Bisa tambahkan validasi di sini
    return new TestCase(json);
  }
}
