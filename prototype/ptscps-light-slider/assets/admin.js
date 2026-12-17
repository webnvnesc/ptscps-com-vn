/* The WP Media Library remains the CMS source of truth; no custom upload API. */
jQuery(($) => {
  $('.ptscps-choose-media').on('click', function () {
    const row = $(this).closest('p').nextAll('.ptscps-media-preview').first();
    // Inputs and preview live as siblings between paragraph headings.
    const preview = $(this).siblings('.ptscps-media-preview');
    const field = $(this).siblings('.ptscps-media-id');
    const picker = wp.media({title:'Chọn ảnh slide',button:{text:'Sử dụng ảnh'},multiple:false,library:{type:'image'}});
    picker.on('select', () => {
      const item = picker.state().get('selection').first().toJSON();
      if (!item || !item.id) return;
      field.val(item.id);
      const url = item.sizes?.medium?.url || item.url;
      const img = $('<img>',{src:url,alt:'',css:{display:'block',maxWidth:'320px',height:'auto'}});
      preview.empty().append(img);
    });
    picker.open();
  });
  $('.ptscps-clear-media').on('click', function () {
    $(this).siblings('.ptscps-media-id').val('');
    $(this).siblings('.ptscps-media-preview').empty();
  });
});
