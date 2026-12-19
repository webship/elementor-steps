<?php
/**
 * Imports the test content of the pack: each JSON file next to this script is one page, post or saved template.
 * A page or template of the same title and type is deleted first, so the import puts the site back as the build
 * left it. Run with WP-CLI: `wp eval-file import.php`.
 *
 * A file holds: post_type, post_title, post_status, author (a login), and either "document" (the builder's
 * document type: wp-page, wp-post, container, section, page) with "elements" (the builder's data), or "content"
 * (a post written without the builder).
 */

use Elementor\Plugin;

foreach ( glob( __DIR__ . '/*.json' ) as $file ) {
	$item = json_decode( file_get_contents( $file ), true );
	if ( ! is_array( $item ) ) {
		WP_CLI::error( "Not JSON: $file" );
	}
	$existing = get_posts( array(
		'post_type'      => $item['post_type'],
		'title'          => $item['post_title'],
		'post_status'    => 'any',
		'posts_per_page' => -1,
		'fields'         => 'ids',
	) );
	foreach ( $existing as $id ) {
		wp_delete_post( $id, true );
	}
	$author = get_user_by( 'login', $item['author'] );
	if ( ! $author ) {
		WP_CLI::error( "No account {$item['author']} for {$item['post_title']}" );
	}
	wp_set_current_user( $author->ID );
	$postarr = array(
		'post_type'   => $item['post_type'],
		'post_title'  => $item['post_title'],
		'post_status' => $item['post_status'],
		'post_author' => $author->ID,
	);
	if ( empty( $item['document'] ) ) {
		$postarr['post_content'] = $item['content'];
		$id = wp_insert_post( $postarr, true );
		if ( is_wp_error( $id ) ) {
			WP_CLI::error( $id->get_error_message() );
		}
		WP_CLI::log( "{$item['post_type']} \"{$item['post_title']}\": $id" );
		continue;
	}
	$document = Plugin::$instance->documents->create( $item['document'], $postarr );
	if ( is_wp_error( $document ) || ! $document ) {
		WP_CLI::error( "The builder did not create {$item['post_title']}" );
	}
	$document->save( array(
		'elements' => $item['elements'],
		'settings' => array( 'post_status' => $item['post_status'] ),
	) );
	WP_CLI::log( "{$item['post_type']} \"{$item['post_title']}\" ({$item['document']}): {$document->get_main_id()}" );
}
