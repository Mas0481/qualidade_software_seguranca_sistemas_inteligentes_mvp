"""O relatório deve refletir sucesso, falha, erro e teste ignorado."""
from backend.test_report import create_report

def test_report_reads_passed_cases_without_exposing_internal_messages(tmp_path):
    xml = tmp_path / "tests.xml"
    xml.write_text('<testsuites><testsuite><testcase name="check" classname="model" time="0.2"/></testsuite></testsuites>')
    report = create_report(xml)
    assert report['summary']['passed_all'] is True
    assert report['summary']['total'] == 1
    assert report['cases'][0]['duration_seconds'] == 0.2
    assert report['fingerprint']

def test_report_does_not_approve_failed_skipped_or_empty_suites(tmp_path):
    xml = tmp_path / "tests.xml"
    xml.write_text('<testsuites><testsuite><testcase name="a"><failure>private</failure></testcase><testcase name="b"><error>private</error></testcase><testcase name="c"><skipped/></testcase></testsuite></testsuites>')
    report = create_report(xml)
    assert report['summary'] == {'total': 3, 'passed': 0, 'failed': 1, 'error': 1, 'skipped': 1, 'passed_all': False}
    assert 'private' not in str(report)
    xml.write_text('<testsuites/>')
    assert create_report(xml)['summary']['passed_all'] is False
