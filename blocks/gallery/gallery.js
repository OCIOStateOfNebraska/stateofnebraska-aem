import {
	button, div, img, figcaption, figure, p, a, domEl
} from '../../scripts/dom-helpers.js';
import { getIndividualIcon } from '../../scripts/utils.js';
import { createOptimizedPicture } from '../../scripts/aem.js';

/**
 * Creates popup with image, caption and link for selected gallery item
 * @param {Object} images //object with image and optional caption and link
 * @param {number} index 
 */
function createModal( images, index ) {
	const item = images[index];
	let media;
	if ( item.type === 'youtube' ) {
		media = item.embed.cloneNode( true );
		if ( item.title && media.title === 'YouTube video player' ) media.title = item.title;
	} else if ( item.type === 'video' ) {
		media = domEl( 'video', { src: item.src, controls: '', playsinline: '', preload: 'metadata', ['aria-label']: item.title } );
	} else {
		media = img( { src: item.image.src, alt: item.image.alt } );
	}
	const modal = domEl (
		'dialog',
		{
			class: 'gallery__modal-overlay',
			['aria-label']: item.type === 'image' ? 'Image viewer' : 'Video viewer',
			...( item.caption ? { ['aria-describedby']: 'fig' + index } : {} )
		},
		div (
			{ 
				class: `gallery__modal-content${item.type !== 'image' ? ' gallery__modal-content--video' : ''}`,
			},
			div (
				{ class: 'modal-controls' },
				button( { class: 'usa-button usa-button--outline', ['aria-label']: item.type === 'image' ? 'Close image' : 'Close video' } ),
			),
			figure (
				{ class: 'image-container' },
				media,
				item.caption? figcaption(
					{ class: 'modal-caption', id: 'fig' + index },
					item.caption + ' ',
				): '',
				item.link ? item.link: ''
			),
		),
	);

	const closeButton = modal.querySelector( '.modal-controls button' );
	getIndividualIcon( closeButton, 'close' );
	
	closeButton.addEventListener( 'click', () => {
		modal.close();
	} );

	modal.addEventListener( 'keydown', ( event ) => {
		if ( event.key === 'Escape' ) {
			event.preventDefault();
			modal.close();
		}
	} );

	modal.addEventListener( 'close', () => {
		modal.remove();
		images[index].button.focus();
	} );
	
	document.body.appendChild( modal );
	modal.showModal();
	closeButton.focus();
}

/**
* Takes override data and creates populated element that is the same as manual entries. This is critical for formatting.
* @param {object} overrideRow - The `overrideRow` is a filtered object returned from search-index.json.
*/
export function buildWithOverrideData( overrideRow ) {
	const image = overrideRow.image;
	const alt = overrideRow.imageAlt;
	
	if( !image  || !alt ){
		return null;
	}
	
	const row = div( {},
		createOptimizedPicture( image, alt || '', false, [{ width: '800' }] ),
		a( { href: overrideRow.path , class: 'usa-button'}, 'Open image page' )
	);
	
	return row;
}

/**
 * Creates gallery block
 * @param {HTMLElement} block 
*/
export default function decorate( block, override=[] ) {
	let rows;

	if ( override.length ) {
		rows = override.map( buildWithOverrideData );
	} else {
		rows = [...block.children];
	}

	const images = [];
	rows.forEach( ( row ) => {
		if( !row ){
			return;
		}
		const mediaCell = row.firstElementChild || row;
		const image = mediaCell.querySelector( 'img' );
		let embed = mediaCell.querySelector( 'iframe[src*="youtube.com/embed/"], iframe[src*="youtube-nocookie.com/embed/"]' );
		const mediaLink = [...mediaCell.querySelectorAll( 'a[href]' )].find( ( element ) => /\.(mp4|mov|m4v|webm|ogv)(?:[?#]|$)/i.test( element.href ) );
		const youtubeLink = [...mediaCell.querySelectorAll( 'a[href]' )].find( ( element ) => /^(www\.|m\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test( element.hostname ) );
		if ( !embed && youtubeLink ) {
			const url = new URL( youtubeLink.href );
			const id = url.hostname.endsWith( 'youtu.be' ) ? url.pathname.split( '/' )[1] : url.searchParams.get( 'v' ) || url.pathname.match( /^\/(?:embed|shorts|live)\/([^/]+)/ )?.[1];
			if ( id ) embed = domEl( 'iframe', { src: `https://www.youtube.com/embed/${encodeURIComponent( id )}?rel=0&color=white`, title: 'YouTube video player', allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture', allowfullscreen: '' } );
		}
		const type = embed ? 'youtube' : mediaLink ? 'video' : 'image';
		if ( type === 'image' && !image ) return;
		const captionCell = row.children[1];
		const captionContent = captionCell?.cloneNode( true );
		captionContent?.querySelectorAll( 'a' ).forEach( ( element ) => element.remove() );
		const caption = captionContent?.matches( 'a' ) ? '' : captionContent?.textContent.trim();
		const authoredTitle = captionCell?.querySelector( 'h1, h2, h3, h4, h5, h6' )?.textContent.trim()
			|| ( type === 'youtube' && embed.title !== 'YouTube video player' ? embed.title : '' );
		const title = authoredTitle || caption
			|| ( mediaLink ? decodeURIComponent( new URL( mediaLink.href ).pathname.split( '/' ).pop() ).replace( /\.[^.]+$/, '' ) : '' )
			|| 'YouTube video';
		const link = captionCell?.querySelector( 'a' ) || ( type === 'image' ? row.querySelector( 'a' ) : null );
		link?.classList.add( 'usa-button--secondary' );
		
		const imageObj ={
			type,
			'image': image,
			embed,
			'src': mediaLink?.href,
			caption,
			title,
			authoredTitle,
			'link': link,
		};
		images.push( imageObj );
	} );
	
	const galleryGrid = div( { class: 'gallery__grid' } );

	const missingAlts = [];
	
	images.forEach( ( imgEl, index ) => {

		if( imgEl.type === 'image' && imgEl.image.alt == '' ){
			missingAlts.push( index+1 );
		}
		else{
			const videoId = imgEl.embed?.src.match( /\/embed\/([^?&/]+)/ )?.[1];
			const placeholder = () => div( { class: 'gallery__video-placeholder', ['aria-hidden']: true } );
			const thumbnail = imgEl.image?.cloneNode( true ) || ( videoId ? img( { src: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, alt: '' } ) : placeholder() );
			if ( videoId && !imgEl.image ) thumbnail.addEventListener( 'error', () => thumbnail.replaceWith( placeholder() ) );
			const galleryItem = button( { 
				class: `gallery__item${imgEl.type !== 'image' ? ' gallery__item--video' : ''}`,
				['aria-label']: `Open ${imgEl.type === 'image' ? 'image' : 'video'} ${index + 1} of ${images.length}: ${imgEl.type === 'image' ? imgEl.image.alt : imgEl.title}`
			}, 
			thumbnail,
			div( { class: 'hover-circle' , ['aria-hidden']: true } ),	
			);

			galleryItem.querySelector( 'a' )?.classList.add( 'hidden' );
			if ( imgEl.type === 'image' ) {
				galleryGrid.appendChild( galleryItem );
			} else {
				const titleElement = p( { class: 'gallery__video-title' }, imgEl.title );
				galleryGrid.appendChild( div( { class: 'gallery__video-item' }, galleryItem, titleElement ) );
				if ( videoId && !imgEl.authoredTitle ) {
					const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent( `https://www.youtube.com/watch?v=${videoId}` )}`;
					fetch( url ).then( ( response ) => response.ok ? response.json() : null ).then( ( data ) => {
						if ( !data?.title ) return;
						imgEl.title = data.title;
						titleElement.textContent = data.title;
						galleryItem.setAttribute( 'aria-label', `Open video ${index + 1} of ${images.length}: ${data.title}` );
					} ).catch( () => {} );
				}
			}
			imgEl['button'] = galleryItem;

			galleryItem.addEventListener( 'click', () => {
				createModal( images, index );
			} );
		}
	} );

	const pagination = block.querySelector( '.usa-pagination' );
	block.textContent = '';
	
	if( missingAlts.length > 0 ){
		const alert = div( 
			{ class: 'usa-alert usa-alert--error usa-alert--no-heading' },
			div( { class: 'usa-alert__body' },
				p( { class: 'usa-alert__text' },
					missingAlts.length == 1?
						`Image number ${missingAlts.toString()} doesn't have an alt text`:
						'Following images don\'t have an alt text: ' + missingAlts.toString()
				)
			)
		);
		block.prepend( alert );
	}

	block.appendChild( galleryGrid );
	if( pagination ){
		block.append( pagination );
	}
}