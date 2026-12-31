from pathlib import Path
src=Path('../relief_projects/src')
root=src/'main/java/io/github/dejanmarlovic/reliefprojects/relief_projects'
def change(file,a,b):
 p=root/(file+'.java')
 s=p.read_bytes()
 assert s.count(a.encode())==1,file
 p.write_bytes(s.replace(a.encode(),b.replace('\n','\r\n' if b'\r\n' in s else '\n').encode()))
change('controller/DocumentVersionController','String status) {','String status,\n            @RequestParam(value = "replacementReason", required = false) String replacementReason) {')
change('controller/DocumentVersionController','date, status);','date, status, replacementReason);')
change('service/DocumentReplacementService','String status) {','''String status, String replacementReason) {
        String reason = replacementReason == null ? "" : replacementReason.strip();
        if (reason.length() > 1000) {
            throw new DocumentVersionException(org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Replacement reason must be 1,000 characters or fewer.");
        }''')
change('service/DocumentReplacementService','dto.setStatus(status);','dto.setStatus(status);\n                dto.setReplacementReason(reason.isEmpty() ? null : reason);')
change('dto/DocumentDTO','    private Integer versionNumber;', '''    private String replacementReason;
    public String getReplacementReason() { return replacementReason; }
    public void setReplacementReason(String value) { replacementReason = value; }

    private Integer versionNumber;''')
change('model/Document','    public void replace(Document predecessor) {','''    public void replace(Document predecessor) {
        replace(predecessor, null);
    }

    @Column(name = "replacement_reason", length = 1000, updatable = false)
    private String replacementReason;
    public String getReplacementReason() { return replacementReason; }

    public void replace(Document predecessor, String reason) {''')
change('model/Document','        predecessorDocumentId = predecessor.getId();','        replacementReason = reason;\n        predecessorDocumentId = predecessor.getId();')
change('serviceImpl/DocumentServiceImpl','document.replace(predecessor);','document.replace(predecessor, dto.getReplacementReason());')
root=Path(str(root).replace('main','test'))
change('ProtectedDocumentDownloadTest','replacements.replace(eq(7L),any(),isNull(),isNull(),isNull())','replacements.replace(eq(7L),any(),isNull(),isNull(),isNull(),isNull())')
change('DocumentMetadataIntegrationTest','var result=service.replaceDocument(active.getId(),replacement("new.pdf"));','''var upload = replacement("new.pdf");
        upload.setReplacementReason("Updated figures");
        var result=service.replaceDocument(active.getId(),upload);''')
change('DocumentMetadataIntegrationTest','assertThat(old.getDocumentPath()).isEqualTo("active-file.pdf");','''assertThat(old.getReplacementReason()).isNull();
        assertThat(service.getDocument(result.getId()).orElseThrow().getReplacementReason()).isEqualTo("Updated figures");
        assertThat(old.getDocumentPath()).isEqualTo("active-file.pdf");''')
p=root/'DocumentReplacementStorageTest.java'
s=p.read_bytes().replace(b'replacements.replace(7L,file,null,null,null)',b'replacements.replace(7L,file,null,null,null,null)').replace(b'replacements.replace(7L,file,null,null,"BAD")',b'replacements.replace(7L,file,null,null,"BAD",null)')
p.write_bytes(s)
with (src/'main/resources/db/migration/V65__document_replacement_reason.sql').open('x') as f:f.write('ALTER TABLE documents ADD COLUMN replacement_reason VARCHAR(1000) NULL;\n')
